import 'express-async-errors';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import morgan from 'morgan';

import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import brandRoutes from './routes/brand.routes';
import customerRoutes from './routes/customer.routes';
import categoryRoutes from './routes/category.routes';
import productRoutes from './routes/product.routes';
import promotionRoutes from './routes/promotion.routes';
import bannerRoutes from './routes/banner.routes';
import zoneRoutes from './routes/zone.routes';
import announcementRoutes from './routes/announcement.routes';
import pfOrderRoutes from './routes/pfOrder.routes';
import pfCustomerRoutes from './routes/pfCustomer.routes';
import pfProductRoutes from './routes/pfProduct.routes';
import pfCategoryRoutes from './routes/pfCategory.routes';
import pfAnnouncementRoutes from './routes/pfAnnouncement.routes';
import pfSettingsRoutes from './routes/pfSettings.routes';
import pfMessageTemplateRoutes from './routes/pfMessageTemplate.routes';
import whatsappStatusRoutes from './routes/whatsappStatus.routes';
import stockRoutes from './routes/stock.routes';
import salesOrderRoutes from './routes/salesOrder.routes';
import { errorHandler } from './middlewares/errorHandler';
import { env } from './config/env';

const app = express();

const allowedOrigins = [
  env.FRONTEND_URL,
  'http://localhost:3000',
  'http://localhost:3002',
  'http://localhost:3003',
  'https://admin-distribuidora.vercel.app',
  'https://puntofiesta.vercel.app',
  'https://puntofiestabahia.com',
  'https://www.puntofiestabahia.com',
];

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error(`CORS: origin ${origin} not allowed`));
      }
    },
    optionsSuccessStatus: 200,
  })
);
app.use(morgan('dev'));
app.use(express.json());

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/brands', brandRoutes);
app.use('/api/v1/customers', customerRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/promotions', promotionRoutes);
app.use('/api/v1/banners', bannerRoutes);
app.use('/api/v1/zones', zoneRoutes);
app.use('/api/v1/announcements', announcementRoutes);
app.use('/api/v1/stock', stockRoutes);
app.use('/api/v1/sales-orders', salesOrderRoutes);
app.use('/api/v1/punto-fiesta/orders', pfOrderRoutes);
app.use('/api/v1/punto-fiesta/customers', pfCustomerRoutes);
app.use('/api/v1/punto-fiesta/products', pfProductRoutes);
app.use('/api/v1/punto-fiesta/categories', pfCategoryRoutes);
app.use('/api/v1/punto-fiesta/announcements', pfAnnouncementRoutes);
app.use('/api/v1/punto-fiesta/settings', pfSettingsRoutes);
app.use('/api/v1/punto-fiesta/message-templates', pfMessageTemplateRoutes);
app.use('/api/v1/punto-fiesta/whatsapp', whatsappStatusRoutes);

app.use(errorHandler);

export default app;
