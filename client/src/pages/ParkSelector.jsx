import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useMode } from '../context/ModeContext';
import { normalizeParkText } from '../utils/parkText';
import './ParkSelector.css';

const PARKS_QUERY_TIMEOUT_MS = 15000;

export default function ParkSelector() {
  const navigate = useNavigate();
  const { mode, toggleMode } = useMode();
  const { user, isQueen, isStaffAuthorized, userParkId, supabase } = useAuth();
  const [parks, setParks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);
  const timeoutRef = useRef(null);
  const abortControllerRef = useRef(null);

  const fetchParks = useCallback(async () => {
    const currentRequestId = ++requestIdRef.current;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setError('');

    try {
      const queryPromise = supabase
        .from('parks')
        .select('id, name, location')
        .order('name')
        .abortSignal(controller.signal);

      const timeoutPromise = new Promise((_, reject) => {
        timeoutRef.current = window.setTimeout(() => {
          controller.abort();
          reject(new Error('Parks are taking longer than expected to load. Please try again.'));
        }, PARKS_QUERY_TIMEOUT_MS);
      });

      const response = await Promise.race([queryPromise, timeoutPromise]);

      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      if (response?.error) {
        throw response.error;
      }

      setParks(Array.isArray(response?.data) ? response.data : []);
    } catch (err) {
      if (currentRequestId !== requestIdRef.current) {
        return;
      }

      console.error('Error fetching parks:', err);
      setParks([]);
      setError(err?.message || 'Failed to load parks. Please try again.');
    } finally {
      if (currentRequestId === requestIdRef.current) {
        if (timeoutRef.current) {
          window.clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
        setLoading(false);
      }
    }
  }, [supabase]);

  useEffect(() => {
    fetchParks();

    return () => {
      requestIdRef.current += 1;
      abortControllerRef.current?.abort();
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [fetchParks]);

  const handleRetry = () => {
    fetchParks();
  };

  const handleParkSelect = (parkId, parkName) => {
    localStorage.setItem('selectedParkId', parkId);
    localStorage.setItem('selectedParkName', parkName);

    // Only switch to Dex mode when the session is staff-authorized.
    if (isStaffAuthorized && mode !== 'dex') {
      toggleMode();
    }

    navigate('/database');
  };

  if (loading && !error) {
    return (
      <main className="page park-selector-page">
        <div className="loading-spinner">Loading parks...</div>
      </main>
    );
  }

  return (
    <main className="page park-selector-page">
      <section className="park-selector-card">
        <p className="park-selector-kicker">Step 1</p>
        <h1>Select A Demo</h1>
        <p className="park-selector-subtitle">
          Choose which demonstration of the ArborTag/ArborDex system you would like to view.
        </p>

        {error && (
          <div className="error-message" role="alert">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary" onClick={handleRetry}>
              Try again
            </button>
          </div>
        )}

        <div className="parks-grid">
          <button
            type="button"
            className="park-card"
            onClick={() => navigate('/landscaper-demo')}
            aria-label="Open Landscaping Addition- SouthWest MO"
          >
            <h3>Landscaping Addition- SouthWest MO</h3>
            <p>SouthWest Missouri property and maintenance planning demo</p>
            <span className="park-card-arrow">→</span>
          </button>

          {parks.length === 0 ? (
            !error && <div className="no-parks"><p>No parks available yet.</p></div>
          ) : (
            parks.map((park) => {
              // Logged-in staff (non-queen) only see their assigned park.
              if (user && !isQueen && userParkId && park.id !== userParkId) {
                return null;
              }

              return (
                <button
                  key={park.id}
                  className="park-card"
                  onClick={() => handleParkSelect(park.id, park.name)}
                  aria-label={`Select ${normalizeParkText(park.name)}`}
                >
                  <h3>{normalizeParkText(park.name)}</h3>
                  {park.location && <p>{normalizeParkText(park.location)}</p>}
                  <span className="park-card-arrow">→</span>
                </button>
              );
            })
          )}
        </div>

        {isQueen && (
          <p className="queen-note">
            ✓ Queen access: You can view all parks
          </p>
        )}
      </section>
    </main>
  );
}
