import { env } from './config/env';
import { sequelize, connectDB } from './config/database';
import { registerAssociations } from './database/associations';
import { whatsappService } from './services/whatsapp.service';
import { PFProductRepository } from './repositories/pfProduct.repository';
import { PFOrderRepository } from './repositories/pfOrder.repository';
import { PFCustomerRepository } from './repositories/pfCustomer.repository';
import { PFMessageTemplateRepository } from './repositories/pfMessageTemplate.repository';
import { ProductRepository } from './repositories/product.repository';
import { UserRepository } from './repositories/user.repository';
import { SalesOrderRepository } from './repositories/salesOrder.repository';
import app from './app';

async function bootstrap() {
  registerAssociations();
  await connectDB();

  await sequelize.sync({ alter: true });
  console.log('Database synced.');

  await new PFProductRepository().backfillMissingCodes();
  await new PFOrderRepository().bootstrapOrderNumberSequence();
  await new PFCustomerRepository().backfillCustomersFromOrders();
  await new PFMessageTemplateRepository().seedDefaults();
  await new ProductRepository().backfillPriceLists();
  await new ProductRepository().backfillCodes();
  await new UserRepository().migrateEmployeeRole();
  await new SalesOrderRepository().bootstrapOrderNumberSequence();

  whatsappService.initialize();

  app.listen(env.PORT, () => {
    console.log(`Server running on port ${env.PORT} [${env.NODE_ENV}]`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
