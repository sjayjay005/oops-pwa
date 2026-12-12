import { Database as Generated } from './database.types';

type Nullable<T> = { [K in keyof T]: T[K] | null };

type PublicSchema = Generated['public'];

type FunctionsAcceptingNull = {
  [K in keyof PublicSchema['Functions']]: Omit<PublicSchema['Functions'][K], 'Args'> & {
    Args: Nullable<PublicSchema['Functions'][K]['Args']>;
  };
};

export type Database = Omit<Generated, 'public'> & {
  public: Omit<PublicSchema, 'Functions'> & { Functions: FunctionsAcceptingNull };
};
