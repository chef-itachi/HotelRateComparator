import type { HotelSearchResponse } from '../../types/hotel';

interface HotelResultsProps {
  loading: boolean;
  error: string | null;
  result: HotelSearchResponse | null;
}

function HotelResults({ loading, error, result }: HotelResultsProps) {
  if (loading) {
    return (
      <section className="results-card results-loading" aria-live="polite">
        <div className="spinner" aria-hidden="true" />
        <p>Checking Supplier A and Supplier B for the best hotel rate...</p>
      </section>
    );
  }

  if (error) {
    return (
      <section className="results-card results-error" role="alert">
        <h2>Search Failed</h2>
        <p>{error}</p>
      </section>
    );
  }

  if (!result) {
    return null;
  }

  if (result.status === 'NO_HOTELS_FOUND') {
    return (
      <section className="results-card results-empty">
        <h2>No hotels found</h2>
        <p>Neither supplier returned available rooms for your search criteria.</p>
        {result.notes && result.notes.length > 0 && (
          <ul className="result-notes">
            {result.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  const { bestRate, notes } = result;

  return (
    <section className="results-card results-success">
      <span className="badge">Best Rate Found</span>
      <h2>{bestRate.name}</h2>
      <div className="rate-details">
        <div className="rate-item">
          <span className="label">Price</span>
          <strong className="price">${bestRate.price} / night</strong>
        </div>
        <div className="rate-item">
          <span className="label">Supplier</span>
          <strong>{bestRate.supplier}</strong>
        </div>
      </div>

      {notes && notes.length > 0 && (
        <ul className="result-notes">
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default HotelResults;

