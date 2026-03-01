/** Type stubs for @noir-lang WASM packages (optional peer dependencies). */

declare module '@noir-lang/noir_js' {
  export class Noir {
    constructor(artifact: Record<string, unknown>);
    init(): Promise<void>;
    execute(inputs: Record<string, string>): Promise<{ witness: Uint8Array }>;
    destroy(): void;
  }
}

declare module '@noir-lang/backend_barretenberg' {
  export class BarretenbergBackend {
    constructor(artifact: Record<string, unknown>, options?: { threads: number });
    generateProof(witness: Uint8Array): Promise<{
      proof: Uint8Array;
      publicInputs: string[];
    }>;
    destroy(): Promise<void>;
  }
}
