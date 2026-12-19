import { Column, type ColumnOptions } from 'typeorm';
import { decimalTransformer, moneyTransformer } from './transformers.js';

/** Column helpers so every module declares money, dates and enums the same way. */
export const MoneyColumn = (options: ColumnOptions = {}) =>
  Column({ type: 'numeric', precision: 12, scale: 2, default: 0, transformer: moneyTransformer, ...options });

export const PercentColumn = (options: ColumnOptions = {}) =>
  Column({ type: 'numeric', precision: 5, scale: 2, default: 0, transformer: decimalTransformer, ...options });

export const DateColumn = (options: ColumnOptions = {}) => Column({ type: 'date', ...options });

export const TextColumn = (options: ColumnOptions = {}) => Column({ type: 'text', ...options });

export const VarcharColumn = (length: number, options: ColumnOptions = {}) => Column({ type: 'varchar', length, ...options });

export const BoolColumn = (defaultValue: boolean, options: ColumnOptions = {}) => Column({ type: 'boolean', default: defaultValue, ...options });

export const IntColumn = (options: ColumnOptions = {}) => Column({ type: 'integer', ...options });

export const UuidColumn = (options: ColumnOptions = {}) => Column({ type: 'uuid', ...options });

export const JsonColumn = <T>(defaultValue: T, options: ColumnOptions = {}) =>
  Column({ type: 'jsonb', default: () => `'${JSON.stringify(defaultValue)}'::jsonb`, ...options });
