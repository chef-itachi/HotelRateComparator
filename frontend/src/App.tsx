import { useRef, useState } from 'react';
import './App.css';
import HotelResults from './components/HotelResults/HotelResults';
import SearchForm from './components/SearchForm/SearchForm';
import { searchHotels } from './services/hotelApi';
import type { HotelSearchRequest, HotelSearchResponse } from './types/hotel';

function App() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<HotelSearchResponse | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleSearch = async (request: HotelSearchRequest) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await searchHotels(request, controller.signal);
      setResult(response);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('Search was cancelled.');
      } else {
        const message = err instanceof Error ? err.message : 'Something went wrong while searching.';
        setError(message);
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleCancel = () => {
    abortControllerRef.current?.abort();
  };

  return (
    <main className="app-container">
      <header className="app-header">
        <h1 className="app-title">Hotel Rate Comparator</h1>
        <p className="app-subtitle">
          Compare live rates across suppliers using Temporal workflows
        </p>
      </header>

      <SearchForm loading={loading} onSearch={handleSearch} onCancel={handleCancel} />
      <HotelResults loading={loading} error={error} result={result} />
    </main>
  );
}

export default App;
