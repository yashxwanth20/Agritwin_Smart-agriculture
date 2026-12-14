import React, { useEffect, useState } from 'react';
import { Calendar, Check, Clock, Droplets, Layers, Sprout, X } from 'lucide-react';
import type { CropSpec, FarmZone } from '../types';

interface CropManagementPanelProps {
  zone: FarmZone;
  crops: CropSpec[];
  saving: boolean;
  onSave: (zoneId: string, newCropType: string) => Promise<void> | void;
  onCancel: () => void;
}

export const CropManagementPanel: React.FC<CropManagementPanelProps> = ({
  zone,
  crops,
  saving,
  onSave,
  onCancel,
}) => {
  const [selectedCrop, setSelectedCrop] = useState(zone.crop_type);

  useEffect(() => {
    setSelectedCrop(zone.crop_type);
  }, [zone.id, zone.crop_type]);

  const activeSpec =
    crops.find((c) => c.name === selectedCrop) || {
      name: selectedCrop,
      category: zone.crop_category,
      growing_duration: zone.growing_duration,
      expected_harvest_period: zone.expected_harvest_period,
      moisture_min: zone.moisture_min,
      moisture_max: zone.moisture_max,
      water_demand: zone.water_demand,
      optimal_temp_max: 32,
      ph_min: 6.0,
      ph_max: 7.0,
      duration_days: 80,
    };

  const hasChanged = selectedCrop !== zone.crop_type;

  return (
    <div className="rounded-2xl border-2 border-emerald-400/70 bg-white p-4 shadow-md transition dark:border-emerald-600/80 dark:bg-emerald-950/90">
      <div className="flex items-start justify-between gap-2 border-b border-emerald-100 pb-3 dark:border-emerald-800/70">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-800 dark:text-emerald-200">
            <Sprout className="h-4 w-4" />
          </div>
          <div>
            <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              Crop Management — {zone.name}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-emerald-200/75">
              Select a crop to update 3D plant models &amp; agronomic targets
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close crop management"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-emerald-900 dark:hover:text-emerald-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3.5 space-y-3 text-xs">
        {/* 1. Current Crop Name */}
        <div className="flex items-center justify-between rounded-xl bg-emerald-50/80 px-3 py-2 dark:bg-emerald-900/50">
          <span className="font-medium text-slate-600 dark:text-emerald-200/80">Current Crop</span>
          <span className="font-bold text-emerald-800 dark:text-emerald-200">{zone.crop_type}</span>
        </div>

        {/* 2. Change Crop Dropdown */}
        <div>
          <label
            htmlFor={`crop-select-${zone.id}`}
            className="mb-1 block font-semibold text-slate-700 dark:text-emerald-100"
          >
            Change Crop
          </label>
          <select
            id={`crop-select-${zone.id}`}
            value={selectedCrop}
            onChange={(e) => setSelectedCrop(e.target.value)}
            className="w-full rounded-xl border border-emerald-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-emerald-700 dark:bg-emerald-900 dark:text-white"
          >
            {crops.map((crop) => (
              <option key={crop.name} value={crop.name}>
                {crop.name} ({crop.category})
              </option>
            ))}
          </select>
        </div>

        {/* 3, 4, 5: Crop Category, Growing Duration, Expected Harvest Period */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-100 bg-stone-50/90 p-2.5 dark:border-emerald-800/60 dark:bg-emerald-900/35">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-emerald-300/75">
              <Layers className="h-3 w-3 text-emerald-600" />
              Crop Category
            </span>
            <p className="mt-0.5 font-bold text-slate-900 dark:text-white">{activeSpec.category}</p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-stone-50/90 p-2.5 dark:border-emerald-800/60 dark:bg-emerald-900/35">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-emerald-300/75">
              <Clock className="h-3 w-3 text-amber-600" />
              Growing Duration
            </span>
            <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
              {activeSpec.growing_duration}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-100 bg-stone-50/90 p-2.5 dark:border-emerald-800/60 dark:bg-emerald-900/35 sm:col-span-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-emerald-300/75">
              <Calendar className="h-3 w-3 text-sky-600" />
              Expected Harvest Period
            </span>
            <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
              {activeSpec.expected_harvest_period}
            </p>
          </div>
        </div>

        {/* Agronomic Preview */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-emerald-50/60 px-3 py-2 text-[11px] text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-100">
          <span className="inline-flex items-center gap-1">
            <Droplets className="h-3.5 w-3.5 text-sky-600" />
            Target Moisture: <b>{activeSpec.moisture_min}–{activeSpec.moisture_max}%</b>
          </span>
          <span>
            Water Demand: <b>{activeSpec.water_demand}</b>
          </span>
        </div>

        {/* 6 & 7: Save Changes + Cancel Buttons */}
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => onSave(zone.id, selectedCrop)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : hasChanged ? 'Save Changes' : 'Confirm Crop'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-emerald-700 dark:bg-emerald-900 dark:text-emerald-100 dark:hover:bg-emerald-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
