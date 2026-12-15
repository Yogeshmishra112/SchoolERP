import { config as loadEnv } from 'dotenv';
import { DynamicModule, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

loadEnv();

@Module({})
export class DatabaseModule {
  static register(): DynamicModule {
    const url = process.env.DATABASE_URL;
    if (!url) {
      return { module: DatabaseModule };
    }

    return {
      module: DatabaseModule,
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          url,
          autoLoadEntities: true,
          synchronize: false,
        }),
      ],
    };
  }
}
