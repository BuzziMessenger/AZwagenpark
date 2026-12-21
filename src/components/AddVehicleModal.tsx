import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { Vehicle } from '../types/fleet.ts';
import { createInitialVehicle, fetchRdwVehicleLive, normalizePlate } from '../lib/fleetStore.ts';

interface AddVehicleModalProps {
  existingVehicles: Vehicle[];
  onClose: () => void;
  onAdd: (vehicle: Vehicle) => void;
}

export function AddVehicleModal({ existingVehicles, onClose, onAdd }: AddVehicleModalProps) {
  const [kenteken, setKenteken] = useState('');
  const [merk, setMerk] = useState('');
  const [autoRdw, setAutoRdw] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const clean = kenteken.trim().toUpperCase();
    const id = normalizePlate(clean);
    if (!clean || id.length < 4) {
      setError('Vul een geldig Nederlands kenteken in.');
      return;
    }
    if (existingVehicles.some((v) => v.id === id)) {
      setError(`Kenteken ${clean} staat al in het wagenpark.`);
      return;
    }
    setSaving(true);
    try {
      let vehicle = createInitialVehicle(clean, merk.trim() || 'Onbekend');
      if (autoRdw) {
        vehicle = await fetchRdwVehicleLive(vehicle, true);
      }
      onAdd(vehicle);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/40 sm:p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl sm:rounded-xl border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-vehicle-title"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 id="add-vehicle-title" className="text-lg font-semibold text-slate-900">
            Bedrijfsbus toevoegen
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Sluiten"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">Kenteken</label>
            <input
              type="text"
              value={kenteken}
              onChange={(e) => setKenteken(e.target.value.toUpperCase())}
              placeholder="Bijv. V-123-AB"
              required
              autoFocus
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 font-mono text-sm uppercase text-slate-900"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Merk (wordt overschreven door RDW)
            </label>
            <input
              type="text"
              value={merk}
              onChange={(e) => setMerk(e.target.value)}
              placeholder="Bijv. Fiat, Mercedes-Benz, Ford"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={autoRdw}
              onChange={(e) => setAutoRdw(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#1E3A5F]"
            />
            Direct APK, merk, emissieklasse en terugroepacties ophalen bij RDW
          </label>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Annuleren
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#1E3A5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#162C49] disabled:opacity-60"
            >
              {saving ? 'Ophalen...' : 'Bus toevoegen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
