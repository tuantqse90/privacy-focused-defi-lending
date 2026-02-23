import { describe, it, expect } from 'vitest';
import {
  PrivacySDKError,
  ProofError,
  NoteNotFoundError,
  RelayerError,
} from '../src/errors.js';

describe('Error hierarchy', () => {
  it('should all extend PrivacySDKError', () => {
    expect(new ProofError('test')).toBeInstanceOf(PrivacySDKError);
    expect(new NoteNotFoundError('0xabc')).toBeInstanceOf(PrivacySDKError);
    expect(new RelayerError('test')).toBeInstanceOf(PrivacySDKError);
  });

  it('should all extend Error', () => {
    expect(new PrivacySDKError('test', 'CODE')).toBeInstanceOf(Error);
    expect(new ProofError('test')).toBeInstanceOf(Error);
  });

  it('should have correct error codes', () => {
    expect(new ProofError('msg').code).toBe('PROOF_ERROR');
    expect(new NoteNotFoundError('0xabc').code).toBe('NOTE_NOT_FOUND');
    expect(new RelayerError('msg').code).toBe('RELAYER_ERROR');
  });

  it('should support optional properties', () => {
    const relayerErr = new RelayerError('bad gateway', 502);
    expect(relayerErr.statusCode).toBe(502);
    expect(relayerErr.message).toBe('bad gateway');
  });
});
