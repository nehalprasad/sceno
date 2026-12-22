export declare const FUNCTIONS: readonly string[];
export declare const FUNCTIONS_HI: Readonly<Record<string, string>>;
export declare class WeddingFormError extends Error { field: string; fn?: string; }
/** mapLink: the venue's Maps pin, a pasted https Google or Apple Maps link. */
export interface WeddingFunctionInput { name: string; at?: string; venue?: string; mapLink?: string }
export interface WeddingForm {
  couple: string[]; city: string; from: string; to?: string; private?: boolean;
  functions: (string | WeddingFunctionInput)[]; couplePhones: string[];
}
export declare function normalisePhone(s: string): string;
export declare function weddingRequest(form: WeddingForm): Record<string, unknown>;
export declare function createWedding(call: (name: string, data: unknown) => Promise<any>, form: WeddingForm, passes: number): Promise<{ id: string; codes: string[] }>;
export declare function joinLink(joinCode: string, passCode: string): string;
export declare const MAX_DAYS: number;
export declare function updateWedding(call: (name: string, data: unknown) => Promise<any>, weddingId: string, form: WeddingForm): Promise<unknown>;
