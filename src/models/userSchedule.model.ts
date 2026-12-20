import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { DayOfWeek, ScheduleRole } from '../shared/types/enums';

interface UserScheduleAttributes {
  id: string;
  userId: string;
  zoneId: string;
  dayOfWeek: DayOfWeek;
  assignmentType: ScheduleRole;
  createdAt?: Date;
  updatedAt?: Date;
}

interface UserScheduleCreationAttributes extends Optional<
  UserScheduleAttributes,
  'id' | 'assignmentType'
> {}

export class UserSchedule
  extends Model<UserScheduleAttributes, UserScheduleCreationAttributes>
  implements UserScheduleAttributes
{
  declare id: string;
  declare userId: string;
  declare zoneId: string;
  declare dayOfWeek: DayOfWeek;
  declare assignmentType: ScheduleRole;
  declare createdAt: Date;
  declare updatedAt: Date;
}

UserSchedule.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    zoneId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
    dayOfWeek: {
      type: DataTypes.ENUM(...Object.values(DayOfWeek)),
      allowNull: false,
    },
    // Vendedor (preventa) o repartidor (entrega). Las filas previas quedan como vendedor.
    assignmentType: {
      type: DataTypes.ENUM(...Object.values(ScheduleRole)),
      allowNull: false,
      defaultValue: ScheduleRole.SELLER,
    },
  },
  {
    sequelize,
    tableName: 'user_schedules',
    modelName: 'UserSchedule',
  }
);
