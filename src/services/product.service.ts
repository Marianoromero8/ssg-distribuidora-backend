import { ProductRepository } from '../repositories/product.repository';
import { BrandRepository } from '../repositories/brand.repository';
import { CategoryRepository } from '../repositories/category.repository';
import { CreateProductDto, UpdateProductDto } from '../types/product.types';
import { NotFoundError } from '../shared/errors/NotFoundError';
import { PaginationOptions, buildPaginatedResponse } from '../shared/utils/pagination';
import { uploadToCloudinary } from '../middlewares/upload';
import { Product } from '../models/product.model';
import { sequelize } from '../config/database';
import { StockService } from './stock.service';
import { StockMovementType } from '../shared/types/enums';

const repo = new ProductRepository();
const brandRepo = new BrandRepository();
const categoryRepo = new CategoryRepository();
const stockService = new StockService();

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
    pagination: PaginationOptions
  ) {
    const result = await repo.findAllAdmin(filters, pagination);
    return buildPaginatedResponse(result, pagination);
  }

  async getById(id: string) {
    const product = await repo.findById(id);
    if (!product) throw new NotFoundError('Product');
    return product;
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
      const product = await repo.create({ ...rest, stock: 0 }, t);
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
      await repo.update(id, rest, t);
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
    return repo.findById(id);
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
