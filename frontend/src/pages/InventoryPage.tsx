import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ClipboardCheck,
  PlusCircle,
  History,
  BookOpen,
  Pencil,
  Trash2,
  Save,
  Plus,
} from 'lucide-react';
import type { Ingredient, MenuItem, UserRole } from '../types';
import { apiFetch } from '../services/api';
import { formatDateTime, formatRp } from '../utils/format';

interface InventoryPageProps {
  role: UserRole;
  refreshSignal: number;
}

interface LedgerRow {
  id: string;
  ingredientName: string;
  unit: string;
  type: string;
  quantityChange: number;
  stockBefore: number;
  stockAfter: number;
  reason: string;
  createdAt: string;
}

interface RecipeRow {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  quantity: number;
  costPerUnit: number;
}

export const InventoryPage: React.FC<InventoryPageProps> = ({ role, refreshSignal }) => {
  const [tab, setTab] = useState<'stock' | 'ledger' | 'bom'>('stock');
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [selectedMenuId, setSelectedMenuId] = useState('');
  const [recipeRows, setRecipeRows] = useState<RecipeRow[]>([]);
  const [addIngId, setAddIngId] = useState('');
  const [addQty, setAddQty] = useState('10');
  const [savingBom, setSavingBom] = useState(false);

  const [modal, setModal] = useState<{ type: 'restock' | 'opname' | 'edit'; ing: Ingredient } | null>(
    null
  );
  const [qtyInput, setQtyInput] = useState('');
  const [costInput, setCostInput] = useState('');
  const [minStockInput, setMinStockInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [msg, setMsg] = useState('');

  const load = async () => {
    const [ingRes, ledRes, mRes] = await Promise.all([
      apiFetch<{ ingredients: Ingredient[] }>('/api/inventory/ingredients'),
      apiFetch<{ ledger: LedgerRow[] }>('/api/inventory/ledger'),
      apiFetch<{ items: MenuItem[] }>('/api/pos/menu'),
    ]);
    setIngredients(ingRes.ingredients);
    setLedger(ledRes.ledger);
    setMenus(mRes.items);
    if (!selectedMenuId && mRes.items.length > 0) {
      setSelectedMenuId(mRes.items[0].id);
    }
    if (!addIngId && ingRes.ingredients.length > 0) {
      setAddIngId(ingRes.ingredients[0].id);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal]);

  const loadRecipe = async (menuId: string) => {
    if (!menuId) return;
    try {
      const r = await apiFetch<{ recipes: RecipeRow[] }>(`/api/inventory/recipes/${menuId}`);
      setRecipeRows(r.recipes);
    } catch {
      setRecipeRows([]);
    }
  };

  useEffect(() => {
    loadRecipe(selectedMenuId);
  }, [selectedMenuId]);

  const handleStockAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modal) return;

    if (modal.type === 'edit') {
      await apiFetch(`/api/inventory/ingredients/${modal.ing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          costPerUnit: Number(costInput) || 0,
          minStock: Number(minStockInput) || 0,
        }),
      });
      setMsg(`Harga & batas min "${modal.ing.name}" diperbarui. HPP resep ikut terupdate.`);
      setModal(null);
      await load();
      await loadRecipe(selectedMenuId);
      return;
    }

    const val = Number(qtyInput);
    if (!Number.isFinite(val) || val < 0) return;

    if (modal.type === 'restock') {
      await apiFetch('/api/inventory/restock', {
        method: 'POST',
        body: JSON.stringify({
          ingredientId: modal.ing.id,
          quantity: val,
          reason: reasonInput || 'Restock bahan',
        }),
      });
      setMsg(`Restock ${modal.ing.name} berhasil.`);
    } else {
      await apiFetch('/api/inventory/opname', {
        method: 'POST',
        body: JSON.stringify({
          ingredientId: modal.ing.id,
          actualStock: val,
          reason: reasonInput,
        }),
      });
      setMsg(`Stock opname ${modal.ing.name} tersimpan.`);
    }
    setModal(null);
    setQtyInput('');
    setReasonInput('');
    load();
  };

  const handleAddRecipeIngredient = () => {
    if (!addIngId) return;
    const ing = ingredients.find((i) => i.id === addIngId);
    const qty = Number(addQty);
    if (!ing || !Number.isFinite(qty) || qty <= 0) return;

    setRecipeRows((prev) => {
      const exists = prev.find((r) => r.ingredientId === ing.id);
      if (exists) {
        return prev.map((r) =>
          r.ingredientId === ing.id ? { ...r, quantity: r.quantity + qty } : r
        );
      }
      return [
        ...prev,
        {
          ingredientId: ing.id,
          ingredientName: ing.name,
          unit: ing.unit,
          quantity: qty,
          costPerUnit: ing.costPerUnit,
        },
      ];
    });
  };

  const handleSaveRecipe = async () => {
    if (!selectedMenuId) return;
    setSavingBom(true);
    try {
      await apiFetch(`/api/inventory/recipes/${selectedMenuId}`, {
        method: 'PUT',
        body: JSON.stringify({
          items: recipeRows.map((r) => ({
            ingredientId: r.ingredientId,
            quantity: r.quantity,
          })),
        }),
      });
      setMsg('Resep BOM & HPP berhasil disimpan!');
      await load();
      await loadRecipe(selectedMenuId);
    } finally {
      setSavingBom(false);
    }
  };

  const lowCount = ingredients.filter((i) => i.isLowStock).length;
  const activeMenu = menus.find((m) => m.id === selectedMenuId);
  const liveCogs = Math.round(recipeRows.reduce((s, r) => s + r.quantity * r.costPerUnit, 0));
  const liveMargin =
    activeMenu && activeMenu.price > 0
      ? Math.round(((activeMenu.price - liveCogs) / activeMenu.price) * 1000) / 10
      : 0;

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-4 md:p-6 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg md:text-xl font-bold text-[var(--text-main)] flex items-center gap-2">
            <Boxes className="w-5 h-5 text-[var(--accent-warm)]" />
            Inventori, Resep (BOM) & Stock Opname
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {ingredients.length} bahan baku •{' '}
            <span className={lowCount > 0 ? 'text-[#EAB308] font-semibold' : 'text-[#22C55E]'}>
              {lowCount} bahan di bawah minimum (Low-Stock Alert)
            </span>
          </p>
        </div>

        <div className="flex bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-xl p-1 overflow-x-auto">
          {[
            { id: 'stock', label: 'Stok Bahan', icon: Boxes },
            { id: 'ledger', label: 'Stock Ledger', icon: History },
            { id: 'bom', label: 'Resep / HPP', icon: BookOpen },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id as typeof tab)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  tab === t.id ? 'bg-[var(--accent-warm)] text-[var(--accent-warm-fg)]' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" /> {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-[#22C55E]/15 border border-[#22C55E]/40 text-xs text-[#22C55E]">
          {msg}
        </div>
      )}

      {tab === 'stock' && (
        <div className="flex-1 overflow-auto bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl">
          <table className="w-full text-left text-xs min-w-[640px]">
            <thead className="bg-[var(--bg-sidebar)] text-[var(--text-muted)] border-b border-[var(--border-subtle)] sticky top-0">
              <tr>
                <th className="p-3.5">Nama Bahan</th>
                <th className="p-3.5">Stok Saat Ini</th>
                <th className="p-3.5">Batas Min.</th>
                <th className="p-3.5">Harga / Unit</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#333333]">
              {ingredients.map((ing) => (
                <tr key={ing.id} className="hover:bg-white/[0.02]">
                  <td className="p-3.5 font-semibold text-[var(--text-main)]">{ing.name}</td>
                  <td className="p-3.5 tabular-nums font-bold text-[var(--text-main)]">
                    {ing.currentStock} {ing.unit}
                  </td>
                  <td className="p-3.5 tabular-nums text-[var(--text-muted)]">
                    {ing.minStock} {ing.unit}
                  </td>
                  <td className="p-3.5 tabular-nums text-[var(--text-main)]">{formatRp(ing.costPerUnit)}</td>
                  <td className="p-3.5">
                    {ing.isLowStock ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EAB308]/20 text-[#EAB308] font-semibold">
                        <AlertTriangle className="w-3 h-3" /> Menipis
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-[#22C55E]/20 text-[#22C55E] font-semibold">
                        Aman
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                    {role === 'owner' && (
                      <button
                        onClick={() => {
                          setModal({ type: 'edit', ing });
                          setCostInput(String(ing.costPerUnit));
                          setMinStockInput(String(ing.minStock));
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] hover:border-[var(--accent-warm)] text-[var(--text-main)] font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3 text-[var(--accent-warm)]" /> Harga
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setModal({ type: 'restock', ing });
                        setQtyInput('');
                        setReasonInput('Pembelian supplier');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-warm)]/20 text-[var(--accent-warm)] font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      <PlusCircle className="w-3.5 h-3.5" /> Restock
                    </button>
                    <button
                      onClick={() => {
                        setModal({ type: 'opname', ing });
                        setQtyInput(String(ing.currentStock));
                        setReasonInput('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-app)] border border-[var(--border-subtle)] text-[var(--text-main)] font-semibold cursor-pointer inline-flex items-center gap-1"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" /> Opname
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="flex-1 overflow-auto bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl">
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead className="bg-[var(--bg-sidebar)] text-[var(--text-muted)] border-b border-[var(--border-subtle)] sticky top-0">
              <tr>
                <th className="p-3.5">Waktu</th>
                <th className="p-3.5">Bahan</th>
                <th className="p-3.5">Tipe</th>
                <th className="p-3.5">Perubahan</th>
                <th className="p-3.5">Sebelum → Sesudah</th>
                <th className="p-3.5">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#333333]">
              {ledger.map((l) => (
                <tr key={l.id}>
                  <td className="p-3.5 text-[var(--text-muted)]">{formatDateTime(l.createdAt)}</td>
                  <td className="p-3.5 font-semibold text-[var(--text-main)]">{l.ingredientName}</td>
                  <td className="p-3.5 uppercase text-[10px] font-bold text-[var(--accent-warm)]">{l.type}</td>
                  <td
                    className={`p-3.5 font-bold tabular-nums ${
                      l.quantityChange >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                    }`}
                  >
                    {l.quantityChange >= 0 ? '+' : ''}
                    {l.quantityChange} {l.unit}
                  </td>
                  <td className="p-3.5 tabular-nums text-[var(--text-main)]">
                    {l.stockBefore} → {l.stockAfter} {l.unit}
                  </td>
                  <td className="p-3.5 text-[var(--text-muted)]">{l.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'bom' && (
        <div className="flex-1 grid md:grid-cols-3 gap-4 overflow-hidden">
          <div className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl p-3 overflow-y-auto space-y-1.5 max-h-60 md:max-h-full">
            <div className="text-xs font-semibold text-[var(--text-muted)] px-2 pb-2">Pilih Menu</div>
            {menus.map((m) => (
              <button
                key={m.id}
                onClick={() => setSelectedMenuId(m.id)}
                className={`w-full p-3 rounded-xl text-left text-xs flex justify-between cursor-pointer ${
                  selectedMenuId === m.id
                    ? 'bg-[var(--accent-warm)]/20 border border-[var(--accent-warm)] text-white font-semibold'
                    : 'bg-[var(--bg-app)] text-[var(--text-main)]'
                }`}
              >
                <span className="truncate pr-2">{m.name}</span>
                <span className="text-[var(--accent-warm)] tabular-nums shrink-0">HPP {formatRp(m.cogs)}</span>
              </button>
            ))}
          </div>

          <div className="md:col-span-2 bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl p-5 overflow-y-auto flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-[var(--text-main)]">
                    Editor Resep (BOM): {activeMenu?.name}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    Harga Jual: {formatRp(activeMenu?.price || 0)} • Estimasi Margin:{' '}
                    <span className="text-[#22C55E] font-bold">{liveMargin}%</span>
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-xs text-[var(--text-muted)]">Total HPP (COGS)</div>
                  <div className="text-lg font-bold text-[var(--accent-warm)] tabular-nums">
                    {formatRp(liveCogs)}
                  </div>
                </div>
              </div>

              {/* Form Tambah Bahan ke Resep (khusus Owner) */}
              {role === 'owner' && (
                <div className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] flex flex-wrap gap-2 items-center">
                  <select
                    value={addIngId}
                    onChange={(e) => setAddIngId(e.target.value)}
                    className="flex-1 min-w-[160px] min-h-[40px] px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                  >
                    {ingredients.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} ({formatRp(i.costPerUnit)}/{i.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={addQty}
                    onChange={(e) => setAddQty(e.target.value)}
                    className="w-24 min-h-[40px] px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddRecipeIngredient}
                    className="min-h-[40px] px-3.5 rounded-lg bg-[var(--accent-warm)] text-[var(--accent-warm-fg)] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Bahan
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {recipeRows.map((r) => (
                  <div
                    key={r.ingredientId}
                    className="p-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-[140px]">
                      <div className="font-semibold text-[var(--text-main)]">{r.ingredientName}</div>
                      <div className="text-[var(--text-muted)]">
                        {formatRp(r.costPerUnit)}/{r.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {role === 'owner' ? (
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={r.quantity}
                          onChange={(e) => {
                            const q = Math.max(0.1, Number(e.target.value) || 0.1);
                            setRecipeRows((prev) =>
                              prev.map((row) =>
                                row.ingredientId === r.ingredientId ? { ...row, quantity: q } : row
                              )
                            );
                          }}
                          className="w-20 min-h-[36px] px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-right text-[var(--text-main)]"
                        />
                      ) : (
                        <span className="font-semibold text-[var(--text-main)]">{r.quantity}</span>
                      )}
                      <span className="text-[var(--text-muted)] w-8">{r.unit}</span>
                      <span className="font-bold text-[var(--accent-warm)] tabular-nums w-24 text-right">
                        {formatRp(r.quantity * r.costPerUnit)}
                      </span>
                      {role === 'owner' && (
                        <button
                          type="button"
                          onClick={() =>
                            setRecipeRows((prev) =>
                              prev.filter((row) => row.ingredientId !== r.ingredientId)
                            )
                          }
                          className="p-1.5 text-[var(--text-muted)] hover:text-[#EF4444] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {role === 'owner' && (
              <button
                type="button"
                disabled={savingBom}
                onClick={handleSaveRecipe}
                className="w-full min-h-[46px] rounded-xl bg-[var(--accent-cta)] hover:bg-[#ff571a] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingBom ? 'Menyimpan...' : 'Simpan Resep & Perbarui HPP'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modal Edit Harga / Restock / Opname */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleStockAction}
            className="bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded-2xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-[var(--text-main)]">
              {modal.type === 'edit'
                ? `Edit Harga & Min Stok: ${modal.ing.name}`
                : modal.type === 'restock'
                  ? `Restock: ${modal.ing.name}`
                  : `Stock Opname: ${modal.ing.name}`}
            </h3>

            {modal.type === 'edit' ? (
              <>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    Harga Beli per {modal.ing.unit} (Rp) — Mempengaruhi HPP
                  </label>
                  <input
                    type="number"
                    step="1"
                    required
                    value={costInput}
                    onChange={(e) => setCostInput(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    Batas Minimum Alert ({modal.ing.unit})
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={minStockInput}
                    onChange={(e) => setMinStockInput(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)]"
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">
                    {modal.type === 'restock'
                      ? `Jumlah masuk (${modal.ing.unit})`
                      : `Stok fisik aktual (${modal.ing.unit}) — Sistem: ${modal.ing.currentStock}`}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={qtyInput}
                    onChange={(e) => setQtyInput(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)]"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[var(--text-muted)] mb-1">Catatan / Alasan</label>
                  <input
                    type="text"
                    required={modal.type === 'opname'}
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    placeholder="Contoh: Rusak, tumpah, kadaluarsa, atau restock..."
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-sm text-[var(--text-main)]"
                  />
                </div>
              </>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--bg-app)] border border-[var(--border-subtle)] text-xs text-[var(--text-main)] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] rounded-xl bg-[var(--accent-cta)] text-xs font-bold text-white cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
