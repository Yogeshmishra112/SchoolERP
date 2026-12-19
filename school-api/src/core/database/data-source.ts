import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import { env } from '../../config/env.js';
import { SnakeNamingStrategy } from '../../common/database/naming.strategy.js';
import { ENTITIES } from './entities.js';

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  url: env.DATABASE_URL,
  // Tables, the migrations table and every raw SQL statement resolve to this schema.
  schema: env.DATABASE_SCHEMA,
  ssl: env.DATABASE_SSL ? { rejectUnauthorized: true } : false,
  entities: ENTITIES,
  migrations: [`${import.meta.dirname}/migrations/*.js`],
  migrationsTableName: 'schema_migrations',
  namingStrategy: new SnakeNamingStrategy(),
  synchronize: false,
  logging: ['error', 'warn', 'migration'],
  extra: {
    options: `-c search_path=${env.DATABASE_SCHEMA === 'public' ? 'public' : `${env.DATABASE_SCHEMA},public`}`,
    max: env.DATABASE_POOL_MAX,
    statement_timeout: 15_000,
    idle_in_transaction_session_timeout: 30_000,
  },
};

/** Used by the TypeORM CLI (migrations) and the seed. */
export default new DataSource(dataSourceOptions);
