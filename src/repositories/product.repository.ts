import { FindAttributeOptions, Transaction, WhereOptions } from 'sequelize';
import { sequelize } from '../config/database';
import { Product } from '../models/product.model';
import { Brand } from '../models/brand.model';
import { Category } from '../models/category.model';
import { CreateProductDto, UpdateProductDto } from '../types/product.types';
import { PaginationOptions } from '../shared/utils/pagination';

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
