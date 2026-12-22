import { ProductRepository } from '../repositories/product.repository';
import { BrandRepository } from '../repositories/brand.repository';
import { CategoryRepository } from '../repositories/category.repository';
import { CreateProductDto, UpdateProductDto } from '../types/product.types';
import { Transaction } from 'sequelize';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { AppError } from '../shared/errors/AppError';
import { PaginationOptions, buildPaginatedResponse } from '../shared/utils/pagination';
import { uploadToCloudinary } from '../middlewares/upload';
import { Product } from '../models/product.model';
import { sequelize } from '../config/database';
import { StockService } from './stock.service';
import { ProductPriceField, StockMovementType } from '../shared/types/enums';
import {
  NewProductPriceChange,
  ProductPriceChangeRepository,
} from '../repositories/productPriceChange.repository';

const repo = new ProductRepository();
const priceChangeRepo = new ProductPriceChangeRepository();
const brandRepo = new BrandRepository();
const categoryRepo = new CategoryRepository();
const stockService = new StockService();

type PriceValues = Partial<Record<ProductPriceField, number | null>>;

// Columna del producto que guarda cada precio de la bitácora.
const PRICE_COLUMNS = {
  [ProductPriceField.GASTRONOMICOS]: 'priceGastronomicos',
  [ProductPriceField.MERCADOS]: 'priceMercados',
  [ProductPriceField.COST]: 'costPrice',
} as const;

// Los DECIMAL llegan de Postgres como string ("1500.00"): se comparan en centavos.
const toCents = (v: number | string | null | undefined) =>
  v === null || v === undefined ? null : Math.round(Number(v) * 100);

// Filas de bitácora para los precios que realmente cambian (old → new).
function diffPrices(
  productId: string,
  before: PriceValues,
  after: PriceValues,
  userId?: string
): NewProductPriceChange[] {
  const rows: NewProductPriceChange[] = [];
  for (const field of Object.values(ProductPriceField)) {
    if (!(field in after)) continue;
    const oldCents = toCents(before[field]);
    const newCents = toCents(after[field]);
    if (oldCents === newCents) continue;
    rows.push({
      productId,
      field,
      oldValue: oldCents === null ? null : oldCents / 100,
      newValue: newCents === null ? null : newCents / 100,
      userId: userId ?? null,
    });
  }
  return rows;
}

// Precios presentes en un alta/edición, indexados por campo de bitácora.
function pickPrices(data: {
  priceGastronomicos?: number;
  priceMercados?: number;
  costPrice?: number | null;
}): PriceValues {
  const values: PriceValues = {};
  for (const field of Object.values(ProductPriceField)) {
    const value = data[PRICE_COLUMNS[field]];
    if (value !== undefined) values[field] = value;
  }
  return values;
}

export class ProductService {
  async getAll(
    filters: {
      categoryId?: string;
      brandId?: string;
      isFeatured?: boolean;
      isPuntoFiesta?: boolean;
    },
    pagination: PaginationOptions
  ) {
    const result = await repo.findAll(filters, pagination);
    return buildPaginatedResponse(result, pagination);
  }

  async getAllAdmin(
    filters: {
      categoryId?: string;
      brandId?: string;
      isFeatured?: boolean;
      available?: boolean;
      isPuntoFiesta?: boolean;
    },
    pagination: PaginationOptions,
    includeCost = false
  ) {
    const result = await repo.findAllAdmin(filters, pagination, includeCost);
    return buildPaginatedResponse(result, pagination);
  }

  async getById(id: string) {
    const product = await repo.findById(id);
    if (!product) throw new NotFoundError('Product');
    return product;
  }

  /** Código pedido (validando que no esté en uso) o el siguiente libre. Con lockCodes tomado. */
  private async resolveCode(code: string | undefined, t: Transaction, excludeId?: string) {
    if (code === undefined) return repo.nextCode(t);
    const taken = await repo.findByCode(code, t, excludeId);
    if (taken) {
      throw new AppError(`El código ${code} ya lo tiene "${taken.productName}"`, 409);
    }
    return code;
  }

  async create(data: CreateProductDto, userId?: string) {
    const brand = await brandRepo.findById(data.brandId);
    if (!brand) throw new NotFoundError('Brand');
    const category = await categoryRepo.findById(data.categoryId);
    if (!category) throw new NotFoundError('Category');

    // El stock inicial entra por el registro de stock (movimiento INITIAL), no
    // escrito directo, para que quede auditado como cualquier otro cambio.
    const { stock = 0, ...rest } = data;
    const productId = await sequelize.transaction(async (t) => {
      await repo.lockCodes(t);
      const code = await this.resolveCode(rest.code, t);
      // `price` (columna legada) queda como espejo del precio Gastronómicos.
      const product = await repo.create(
        { ...rest, code, price: rest.priceGastronomicos, stock: 0 },
        t
      );
      const priceRows = diffPrices(product.id, {}, pickPrices(rest), userId);
      if (priceRows.length) await priceChangeRepo.createMany(priceRows, t);
      if (stock > 0) {
        await stockService.applyMovements(
          [{ productId: product.id, quantity: stock }],
          { type: StockMovementType.INITIAL, userId },
          t
        );
      }
      return product.id;
    });
    return Product.findByPk(productId);
  }

  async update(id: string, data: UpdateProductDto, userId?: string) {
    const product = await repo.findById(id);
    if (!product) throw new NotFoundError('Product');
    if (data.brandId) {
      const brand = await brandRepo.findById(data.brandId);
      if (!brand) throw new NotFoundError('Brand');
    }
    if (data.categoryId) {
      const category = await categoryRepo.findById(data.categoryId);
      if (!category) throw new NotFoundError('Category');
    }
    // Un cambio de stock desde el formulario del producto se registra como
    // ajuste manual (si el valor no cambió, no se genera movimiento).
    const { stock, ...rest } = data;
    await sequelize.transaction(async (t) => {
      if (rest.code !== undefined) {
        await repo.lockCodes(t);
        await this.resolveCode(rest.code, t, id);
      }
      const newPrices = pickPrices(rest);
      if (Object.keys(newPrices).length) {
        const current = await repo.findPricesForUpdate(id, t);
        const before: PriceValues = {};
        for (const field of Object.values(ProductPriceField)) {
          before[field] = current?.[PRICE_COLUMNS[field]] ?? null;
        }
        const priceRows = diffPrices(id, before, newPrices, userId);
        if (priceRows.length) await priceChangeRepo.createMany(priceRows, t);
      }
      const legacyPrice =
        rest.priceGastronomicos !== undefined ? { price: rest.priceGastronomicos } : {};
      await repo.update(id, { ...rest, ...legacyPrice }, t);
      if (stock !== undefined) {
        await stockService.setStock(
          id,
          stock,
          {
            type: StockMovementType.MANUAL_ADJUSTMENT,
            note: 'Edición manual desde el producto',
            userId,
          },
          t
        );
      }
    });
    return repo.findById(id, true);
  }

  async getPriceHistory(id: string) {
    const product = await repo.findById(id);
    if (!product) throw new NotFoundError('Product');
    return priceChangeRepo.findByProduct(id);
  }

  async uploadImage(id: string, file: Express.Multer.File) {
    const product = await repo.findById(id);
    if (!product) throw new NotFoundError('Product');
    const productImage = await uploadToCloudinary(file.buffer, 'ssg/products');
    await Product.update({ productImage }, { where: { id } });
    return repo.findById(id);
  }

  async delete(id: string) {
    const product = await repo.findById(id);
    if (!product) throw new NotFoundError('Product');
    await repo.softDelete(id);
  }

  async hardDelete(id: string) {
    const product = await repo.findById(id);
    if (!product) throw new NotFoundError('Product');
    await repo.hardDelete(id);
  }
}
