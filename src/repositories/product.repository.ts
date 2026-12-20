import { Transaction, WhereOptions } from 'sequelize';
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
      include: ASSOCIATIONS,
      order: [['productName', 'ASC']],
      limit: pagination.limit,
      offset: pagination.offset,
    });
  }

  findAllAdmin(filters: FilterOptions, pagination: PaginationOptions) {
    const where: WhereOptions = {};
    if (filters.categoryId) where.categoryId = filters.categoryId;
    if (filters.brandId) where.brandId = filters.brandId;
    if (filters.isFeatured !== undefined) where.isFeatured = filters.isFeatured;
    if (filters.available !== undefined) where.available = filters.available;
    if (filters.isPuntoFiesta !== undefined) where.isPuntoFiesta = filters.isPuntoFiesta;

    return Product.findAndCountAll({
      where,
      include: ASSOCIATIONS,
      order: [['productName', 'ASC']],
      limit: pagination.limit,
      offset: pagination.offset,
    });
  }

  findById(id: string) {
    return Product.findByPk(id, { include: ASSOCIATIONS });
  }

  create(data: CreateProductDto, t?: Transaction) {
    return Product.create(data, { transaction: t });
  }

  update(id: string, data: UpdateProductDto, t?: Transaction) {
    return Product.update(data, { where: { id }, transaction: t });
  }

  softDelete(id: string) {
    return Product.update({ available: false }, { where: { id } });
  }

  hardDelete(id: string) {
    return Product.destroy({ where: { id } });
  }
}
