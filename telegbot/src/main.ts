import { config } from 'dotenv';

config();

import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const config = new DocumentBuilder()
    .setTitle('Telegbot API')
    .setDescription('Telegram channel info and post API. Requires bot in channel as admin.')
    .setVersion('1.0')
    .addTag('channel', 'Channel info, post, forward-message, send-message')
    .addTag('notify', 'Send private message to user')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });
  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
