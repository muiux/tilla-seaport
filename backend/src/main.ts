import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { EtlService } from './etl/etl.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({ origin: 'http://localhost:5173' });

  const etl = app.get(EtlService);
  await etl.run();

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
