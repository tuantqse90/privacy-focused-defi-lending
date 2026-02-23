import React, { useState } from 'react';
import { useAppStore } from '../store/useAppStore.js';

export function ConnectForm() {
  const { setSecretKey } = useAppStore();
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  const handleConnect = () => {
    const trimmed = input.trim();
    if (!trimmed) {
      setError('Secret key is required');
      return;
    }
    if (!/^0x[0-9a-fA-F]+$/.test(trimmed)) {
      setError('Invalid hex format. Must start with 0x');
      return;
    }
    setError('');
    setSecretKey(trimmed);
  };

  return (
    <div className="connect-form">
      <h2>Connect Wallet</h2>
      <p>Enter your secret key to access your private positions.</p>
      <div className="form-group">
        <input
          type="password"
          placeholder="0x..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="input-field"
          data-testid="secret-key-input"
        />
        <button onClick={handleConnect} className="btn btn-primary" data-testid="connect-btn">
          Connect
        </button>
      </div>
      {error && <p className="error-text" data-testid="connect-error">{error}</p>}
    </div>
  );
}
