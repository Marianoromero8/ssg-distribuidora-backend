import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import type { Zone } from './zone.model';

interface BarrioAttributes {
  id: string;
  name: string;
  // Nombre normalizado (mayúsculas, sin acentos ni signos): un barrio no puede
  // repetirse, ni siquiera en otra zona, porque cada barrio está en una sola zona.
  nameNorm: string;
  zoneId: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

type BarrioCreationAttributes = Optional<BarrioAttributes, 'id' | 'isActive'>;

// Barrio dentro de una zona (jerarquía territorial Zonas → Barrios, spec 4.1).
// El cliente se vincula a un barrio y, a través de él, a su zona.
export class Barrio
  extends Model<BarrioAttributes, BarrioCreationAttributes>
  implements BarrioAttributes
{
  declare id: string;
  declare name: string;
  declare nameNorm: string;
  declare zoneId: string;
  declare isActive: boolean;
  declare createdAt: Date;
  declare updatedAt: Date;
  declare zone?: Zone;
}

Barrio.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING(100), allowNull: false },
    nameNorm: { type: DataTypes.STRING(100), allowNull: false },
    zoneId: { type: DataTypes.UUID, allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  {
    sequelize,
    tableName: 'barrios',
    modelName: 'Barrio',
    indexes: [
      { name: 'barrios_name_norm_unique', unique: true, fields: ['name_norm'] },
      { name: 'barrios_zone_id_idx', fields: ['zone_id'] },
    ],
  }
);
