import { useCallback, useEffect, useState } from 'react';
import { shopsenseApi } from './services/apiClient.js';
import { AlertDetailModal } from './components/AlertDetailModal.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { InventoryPage } from './pages/InventoryPage.jsx';
import { AlertsPage } from './pages/AlertsPage.jsx';
import { SalesLedgerPage } from './pages/SalesLedgerPage.jsx';
import { PromotionsPage } from './pages/PromotionsPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'inventory', label: 'Inventory & Batches' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'sales', label: 'Sales & Ledger' },
  { id: 'promotions', label: 'Promotions Studio' },
  { id: 'settings', label: 'Settings & Guide' }
];

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboard, setDashboard] = useState(null);
  const [dashLoading, setDashLoading] = useState(true);
  const [dashError, setDashError] = useState('');
  const [recalculating, setRecalculating] = useState(false);

  const [selectedAlert, setSelectedAlert] = useState(null);
  const [alertAfterSaveCallback, setAlertAfterSaveCallback] = useState(null);

  const [initialInventoryProductId, setInitialInventoryProductId] = useState(null);
  const [initialPromoSelection, setInitialPromoSelection] = useState(null);

  const loadDashboard = useCallback(async () => {
    setDashLoading(true);
    setDashError('');
    try {
      const res = await shopsenseApi.getDashboard();
      setDashboard(res.data);
    } catch (err) {
      setDashError(err.message);
    } finally {
      setDashLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleRecalculate() {
    setRecalculating(true);
    try {
      await shopsenseApi.recalculateIntelligence();
      await loadDashboard();
    } finally {
      setRecalculating(false);
    }
  }

  async function handleUpdateAlertStatus(alertId, payload) {
    await shopsenseApi.updateAlertStatus(alertId, payload);
    await loadDashboard();
    if (alertAfterSaveCallback) {
      await alertAfterSaveCallback();
    }
  }

  function openAlertModal(alert, afterSave = null) {
    setSelectedAlert(alert);
    setAlertAfterSaveCallback(() => afterSave);
  }

  function handleLaunchPromotion(productId, conditionType = '') {
    setInitialPromoSelection({ productId, conditionType });
    setActiveTab('promotions');
  }

  function handleInspectProduct(productId) {
    setInitialInventoryProductId(productId);
    setActiveTab('inventory');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-teal-800 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-800 text-sm font-extrabold text-white">
                S
              </span>
              <h1 className="text-xl font-extrabold tracking-tight text-slate-900">ShopSense</h1>
              <span className="rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-900">
                Public Demo
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Deterministic Inventory Triage &amp; Gemini Multilingual Promo Assistant
            </p>
          </div>

          <nav aria-label="Main navigation" className="flex flex-wrap gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveTab(item.id)}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-teal-800 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {item.label}
                  {item.id === 'alerts' && dashboard?.kpis?.openAlertCount > 0 && (
                    <span
                      className={`ml-1.5 rounded-full px-1.5 py-0.5 text-xs ${
                        active ? 'bg-teal-950 text-white' : 'bg-red-100 text-red-900'
                      }`}
                    >
                      {dashboard.kpis.openAlertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-6">
        {activeTab === 'dashboard' && (
          <DashboardPage
            dashboard={dashboard}
            loading={dashLoading}
            error={dashError}
            onRetry={loadDashboard}
            onRecalculate={handleRecalculate}
            recalculating={recalculating}
            onOpenAlert={(alert) => openAlertModal(alert)}
            onLaunchPromotion={handleLaunchPromotion}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'inventory' && (
          <InventoryPage
            initialProductId={initialInventoryProductId}
            onClearInitialProduct={() => setInitialInventoryProductId(null)}
            onLaunchPromotion={handleLaunchPromotion}
            onDataChanged={loadDashboard}
          />
        )}

        {activeTab === 'alerts' && (
          <AlertsPage
            onOpenAlert={openAlertModal}
            onLaunchPromotion={handleLaunchPromotion}
          />
        )}

        {activeTab === 'sales' && <SalesLedgerPage onDataChanged={loadDashboard} />}

        {activeTab === 'promotions' && (
          <PromotionsPage
            initialSelection={initialPromoSelection}
            onClearInitialSelection={() => setInitialPromoSelection(null)}
          />
        )}

        {activeTab === 'settings' && <SettingsPage onDataChanged={loadDashboard} />}
      </main>

      <AlertDetailModal
        key={selectedAlert?.alertId || 'closed'}
        alert={selectedAlert}
        isOpen={Boolean(selectedAlert)}
        onClose={() => setSelectedAlert(null)}
        onUpdateStatus={handleUpdateAlertStatus}
        onLaunchPromotion={handleLaunchPromotion}
        onInspectProduct={handleInspectProduct}
      />

      <footer className="mt-10 border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-600">
        ShopSense • Deterministic Stock Triage &amp; Merchant-Approved Multilingual Promotions
      </footer>
    </div>
  );
}
