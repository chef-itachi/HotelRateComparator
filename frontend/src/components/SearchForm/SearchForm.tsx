import { useState, type FormEvent } from 'react';
import type { HotelSearchRequest } from '../../types/hotel';

interface SearchFormProps {
  loading: boolean;
  onSearch: (request: HotelSearchRequest) => void;
  onCancel: () => void;
}

function getDefaultDates() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayAfter = new Date();
  dayAfter.setDate(dayAfter.getDate() + 3);

  return {
    checkIn: tomorrow.toISOString().slice(0, 10),
    checkOut: dayAfter.toISOString().slice(0, 10),
  };
}

function SearchForm({ loading, onSearch, onCancel }: SearchFormProps) {
  const defaults = getDefaultDates();
  const [city, setCity] = useState('Paris');
  const [checkIn, setCheckIn] = useState(defaults.checkIn);
  const [checkOut, setCheckOut] = useState(defaults.checkOut);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedCity = city.trim();
    if (!trimmedCity) {
      setFormError('Please enter a city.');
      return;
    }
    if (!checkIn || !checkOut) {
      setFormError('Please select both check-in and check-out dates.');
      return;
    }
    if (checkOut <= checkIn) {
      setFormError('Check-out date must be after check-in date.');
      return;
    }

    setFormError(null);
    onSearch({
      city: trimmedCity,
      checkIn,
      checkOut,
    });
  };

  return (
    <form className="search-form" onSubmit={handleSubmit}>
      <div className="form-field">
        <label htmlFor="city">City</label>
        <input
          id="city"
          name="city"
          type="text"
          placeholder="e.g. Paris, London, Tokyo"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          disabled={loading}
        />
      </div>

      <div className="form-row">
        <div className="form-field">
          <label htmlFor="checkIn">Check-in Date</label>
          <input
            id="checkIn"
            name="checkIn"
            type="date"
            value={checkIn}
            onChange={(e) => setCheckIn(e.target.value)}
            disabled={loading}
          />
        </div>

        <div className="form-field">
          <label htmlFor="checkOut">Check-out Date</label>
          <input
            id="checkOut"
            name="checkOut"
            type="date"
            value={checkOut}
            onChange={(e) => setCheckOut(e.target.value)}
            disabled={loading}
          />
        </div>
      </div>

      {formError && <p className="field-error" role="alert">{formError}</p>}

      <div className="form-actions">
        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Comparing rates...' : 'Search Best Rate'}
        </button>

        {loading && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel Search
          </button>
        )}
      </div>
    </form>
  );
}

export default SearchForm;