import { useEffect, useState } from 'react';
import { healthApi } from './services/apiClient.js';

export default function App() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    healthApi
      .check()
      .then((res) => setHealth(res.data))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <h1 className="text-xl font-bold text-teal-900">ShopSense</h1>
          <span className="text-sm font-medium text-slate-700">
            Inventory Intelligence &amp; Hyperlocal Promo Assistant
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-semibold text-slate-900">System Foundation</h2>
          {error ? (
            <p role="alert" className="mt-2 text-sm font-medium text-red-700">
              {error}
            </p>
          ) : health ? (
            <p className="mt-2 text-sm text-slate-700">
              API Status: <strong>{health.status}</strong> ({health.storageMode})
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-600">Connecting to backend...</p>
          )}
        </section>
      </main>
    </div>
  );
}
