import React, { useMemo, useState } from 'react';
import {
  getCitiesForLga,
  getCitiesForState,
  getLgasForState,
  getStateNames,
} from '../../lib/locations';

export interface LocationValue {
  state: string;
  lga: string;
  city: string;
}

const OTHER_CITY_SENTINEL = '__OTHER_CITY__';

export function LocationSelector({
  value,
  onChange,
  required = false,
  compact = false,
  labelPrefix = '',
}: {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  required?: boolean;
  compact?: boolean;
  labelPrefix?: string;
}) {
  const states = useMemo(() => getStateNames(), []);
  const lgas = useMemo(() => getLgasForState(value.state), [value.state]);
  const lgaCities = useMemo(
    () => getCitiesForLga(value.state, value.lga),
    [value.state, value.lga]
  );
  const stateCities = useMemo(
    () => getCitiesForState(value.state),
    [value.state]
  );

  const otherStateCities = useMemo(() => {
    const lgaSet = new Set(lgaCities.map((c) => c.toLowerCase()));
    return stateCities.filter((c) => !lgaSet.has(c.toLowerCase()));
  }, [lgaCities, stateCities]);

  const allListedCitiesSet = useMemo(
    () => new Set(stateCities.map((c) => c.toLowerCase())),
    [stateCities]
  );

  const [customCityMode, setCustomCityMode] = useState(false);
  const isCustomValue =
    Boolean(value.city) && !allListedCitiesSet.has(value.city.toLowerCase());
  const showCustomInput =
    customCityMode || isCustomValue || (Boolean(value.state) && stateCities.length === 0);

  const handleStateChange = (state: string) => {
    const nextLgas = getLgasForState(state);
    setCustomCityMode(false);
    onChange({
      state,
      lga: nextLgas.length === 1 ? nextLgas[0] : '',
      city: '',
    });
  };

  const handleLgaChange = (lga: string) => {
    setCustomCityMode(false);
    onChange({
      state: value.state,
      lga,
      city: '',
    });
  };

  const inputCls = compact
    ? 'w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#172B4D] outline-none focus:border-[#1769E8]'
    : 'w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#172B4D] outline-none focus:border-[#1769E8]';

  const labelCls = compact
    ? 'block text-xs font-semibold text-[#172B4D] mb-1'
    : 'block text-sm font-semibold text-[#172B4D] mb-1';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div>
        <label className={labelCls}>
          {labelPrefix ? `${labelPrefix} ` : ''}State{required ? ' *' : ''}
        </label>
        <select
          required={required}
          value={value.state}
          onChange={(e) => handleStateChange(e.target.value)}
          className={inputCls}
        >
          <option value="">Select state</option>
          {states.map((st) => (
            <option key={st} value={st}>
              {st === 'FCT' ? 'FCT (Abuja)' : st}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelCls}>
          LGA{required ? ' *' : ''}
        </label>
        <select
          required={required}
          disabled={!value.state}
          value={value.lga}
          onChange={(e) => handleLgaChange(e.target.value)}
          className={`${inputCls} disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]`}
        >
          <option value="">{value.state ? `Select LGA (${lgas.length})` : 'Choose state first'}</option>
          {lgas.map((lga) => (
            <option key={lga} value={lga}>
              {lga}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelCls}>
          City / Town{required ? ' *' : ''}
        </label>
        {!showCustomInput ? (
          <select
            required={required}
            disabled={!value.state}
            value={value.city}
            onChange={(e) => {
              if (e.target.value === OTHER_CITY_SENTINEL) {
                setCustomCityMode(true);
                onChange({ ...value, city: '' });
              } else {
                onChange({ ...value, city: e.target.value });
              }
            }}
            className={`${inputCls} disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]`}
          >
            <option value="">
              {value.state ? `Select city / town (${stateCities.length})` : 'Choose state first'}
            </option>
            {lgaCities.length > 0 && value.lga ? (
              <>
                <optgroup label={`In ${value.lga}`}>
                  {lgaCities.map((city) => (
                    <option key={`lga-${city}`} value={city}>
                      {city}
                    </option>
                  ))}
                </optgroup>
                {otherStateCities.length > 0 && (
                  <optgroup label={`All Other Cities & Towns in ${value.state === 'FCT' ? 'FCT (Abuja)' : value.state}`}>
                    {otherStateCities.map((city) => (
                      <option key={`st-${city}`} value={city}>
                        {city}
                      </option>
                    ))}
                  </optgroup>
                )}
              </>
            ) : (
              stateCities.map((city) => (
                <option key={`all-${city}`} value={city}>
                  {city}
                </option>
              ))
            )}
            <option value={OTHER_CITY_SENTINEL}>Other (type city / town)…</option>
          </select>
        ) : (
          <div className="space-y-1">
            <input
              type="text"
              required={required}
              disabled={!value.state}
              value={value.city}
              onChange={(e) => onChange({ ...value, city: e.target.value })}
              placeholder={value.state ? 'Enter city or town' : 'Choose state first'}
              className={`${inputCls} disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]`}
            />
            {stateCities.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCustomCityMode(false);
                  if (!allListedCitiesSet.has(value.city.toLowerCase())) {
                    onChange({ ...value, city: '' });
                  }
                }}
                className="text-[11px] font-semibold text-[#1769E8] hover:text-[#0B47A1]"
              >
                Choose from {value.state === 'FCT' ? 'FCT (Abuja)' : value.state} list ({stateCities.length})
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
