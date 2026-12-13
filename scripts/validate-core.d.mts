import type { ValidateFunction } from 'ajv'
export declare const NON_PACK_FILES: Set<string>
export declare function isPackFile(file: string): boolean
export declare function compileSchema(schema: unknown): ValidateFunction
export declare function referentialErrors(pack: unknown): string[]
export declare function validatePack(pack: unknown, validateFn: ValidateFunction, fileSlug?: string): string[]
export declare function validateIndex(index: unknown, packs: Record<string, { slug: string; name: string; country: string }>): string[]
