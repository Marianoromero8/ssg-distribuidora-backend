import { FindAttributeOptions, Op, Transaction, WhereOptions } from 'sequelize';
import { sequelize } from '../config/database';
import { Product } from '../models/product.model';
import { Brand } from '../models/brand.model';
import { Category } from '../models/category.model';
import { CreateProductDto, UpdateProductDto } from '../types/product.types';
import { PaginationOptions } from '../shared/utils/pagination';
import { AppError } from '../shared/errors/AppError';

interface FilterOptions {
  categoryId?: string;
  brandId?: string;
  isFeatured?: boolean;
  available?: boolean;
  isPuntoFiesta?: boolean;
}

// El precio de costo es solo para ADMIN: se excluye de toda consulta salvo que
// se pida explícitamente.
const WITHOUT_COST: FindAttributeOptions = { exclude: ['costPrice'] };
const attributesFor = (includeCost: boolean) => (includeCost ? undefined : WITHOUT_COST);

const ASSOCIATIONS = [
  { model: Brand, as: 'brand', attributes: ['id', 'brandName', 'brandImage'] },
  { model: Category, as: 'category', attributes: ['id', 'categoryName', 'parentCategoryId'] },
];

export class ProductRepository {
  findAll(filters: FilterOptions, pagination: PaginationOptions) {
    const where: WhereOptions = { available: true };
    if (filters.categoryId) where.categoryId = filters.categoryId;
    if (filters.brandId) where.brandId = filters.brandId;
    if (filters.isFeatured !== undefined) where.isFeatured = filters.isFeatured;
    if (filters.isPuntoFiesta !== undefined) where.isPuntoFiesta = filters.isPuntoFiesta;

    return Product.findAndCountAll({
      where,
      attributes: WITHOUT_COST,
      include: ASSOCIATIONS,
      order: [['productName', 'ASC']],
      limit: pagination.limit,
      offset: pagination.offset,
    });
  }

  findAllAdmin(filters: FilterOptions, pagination: PaginationOptions, includeCost = false) {
    const where: WhereOptions = {};
    if (filters.categoryId) where.categoryId = filters.categoryId;
    if (filters.brandId) where.brandId = filters.brandId;
    if (filters.isFeatured !== undefined) where.isFeatured = filters.isFeatured;
    if (filters.available !== undefined) where.available = filters.available;
    if (filters.isPuntoFiesta !== undefined) where.isPuntoFiesta = filters.isPuntoFiesta;

    return Product.findAndCountAll({
      where,
      attributes: attributesFor(includeCost),
      include: ASSOCIATIONS,
      order: [['productName', 'ASC']],
      limit: pagination.limit,
      offset: pagination.offset,
    });
  }

  findById(id: string, includeCost = false) {
    return Product.findByPk(id, { attributes: attributesFor(includeCost), include: ASSOCIATIONS });
  }

  // Solo los precios, con lock de fila: el valor "anterior" de la bitácora debe
  // ser el real aunque dos ADMIN editen el mismo producto a la vez.
  findPricesForUpdate(id: string, t: Transaction) {
    return Product.findByPk(id, {
      attributes: ['id', 'priceGastronomicos', 'priceMercados', 'costPrice'],
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
  }

  create(data: CreateProductDto & { price: number }, t?: Transaction) {
    return Product.create(data, { transaction: t });
  }

  update(id: string, data: UpdateProductDto & { price?: number }, t?: Transaction) {
    return Product.update(data, { where: { id }, transaction: t });
  }

  /**
   * Serializa la asignación de códigos (alta, cambio de código, backfill) hasta
   * el fin de la transacción: dos altas a la vez no toman el mismo número.
   */
  async lockCodes(t: Transaction) {
    await sequelize.query(`SELECT pg_advisory_xact_lock(hashtext('products.code'))`, {
      transaction: t,
    });
  }

  findByCode(code: string, t: Transaction, excludeId?: string) {
    const where: WhereOptions = { code };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    return Product.findOne({ where, attributes: ['id', 'productName'], transaction: t });
  }

  /** Siguiente código libre: el más alto + 1, con 4 dígitos. Llamar con lockCodes tomado. */
  async nextCode(t: Transaction): Promise<string> {
    const [rows] = await sequelize.query(
      `SELECT COALESCE(MAX(code::int), 0) + 1 AS next FROM products WHERE code ~ '^[0-9]{4}$'`,
      { transaction: t }
    );
    const next = Number((rows as { next: number | string }[])[0].next);
    if (next > 9999) throw new AppError('No quedan códigos de producto libres (máximo 9999)', 409);
    return String(next).padStart(4, '0');
  }

  /**
   * Migración idempotente al arrancar: a cada producto sin código le asigna el
   * siguiente libre, en orden de alta. Después completa el código en los
   * renglones de pedidos de venta que se cargaron antes de que existiera.
   */
  async backfillCodes() {
    const count = await sequelize.transaction(async (t) => {
      await this.lockCodes(t);
      const [missing] = (await sequelize.query(
        `SELECT id FROM products WHERE code IS NULL ORDER BY created_at, id`,
        { transaction: t }
      )) as [{ id: string }[], unknown];
      for (const p of missing) {
        await Product.update(
          { code: await this.nextCode(t) },
          { where: { id: p.id }, transaction: t }
        );
      }
      return missing.length;
    });
    if (count > 0) console.log(`Product codes assigned to ${count} products.`);
    await sequelize.query(
      `UPDATE sales_order_items i SET product_code = p.code
         FROM products p
        WHERE i.product_id = p.id AND i.product_code IS NULL;`
    );
  }

  // Migración idempotente al arrancar: los productos previos a las listas de
  // precios tenían un único `price`; se copia a ambas listas donde falten.
  async backfillPriceLists() {
    const [, affected] = await sequelize.query(
      `UPDATE products
          SET price_gastronomicos = COALESCE(price_gastronomicos, price),
              price_mercados = COALESCE(price_mercados, price)
        WHERE price_gastronomicos IS NULL OR price_mercados IS NULL;`
    );
    const count = (affected as { rowCount?: number } | undefined)?.rowCount ?? 0;
    if (count > 0) console.log(`Price lists backfilled for ${count} products.`);
  }

  softDelete(id: string) {
    return Product.update({ available: false }, { where: { id } });
  }

  hardDelete(id: string) {
    return Product.destroy({ where: { id } });
  }
}
