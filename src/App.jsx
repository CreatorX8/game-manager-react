import { useEffect, useState } from 'react';
import { GoogleLogin, googleLogout } from '@react-oauth/google';
import './App.css';

const API_URL = 'http://localhost:8080/api/games';
const DEVELOPER_API_URL = 'http://localhost:8080/api/developers';
const USER_API_URL = 'http://localhost:8080/api/users';
const ADMIN_DASHBOARD_API_URL = 'http://localhost:8080/api/admin/dashboard';
const CONSENT_VERSION = 'google-profile-registration-v1';

function App() {
  const [games, setGames] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [newDeveloperName, setNewDeveloperName] = useState('');

  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [rating, setRating] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('title');

  const [idToken, setIdToken] = useState(
      () => sessionStorage.getItem('googleIdToken')
  );

  const [error, setError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [showSignupConsent, setShowSignupConsent] = useState(false);
  const [signupConsent, setSignupConsent] = useState(false);
  const [signupConfirmation, setSignupConfirmation] = useState(null);
  const [signupNotice, setSignupNotice] = useState('');

  // Admin-only statistics retrieved from PostgreSQL via Spring Boot.
  const [dashboardStats, setDashboardStats] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState('');

  // Authentication headers
  const authHeaders = () => ({
    Authorization: `Bearer ${idToken}`
  });

  // Reset game form
  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setGenre('');
    setRating('');
    setNewDeveloperName('');
  };

  // Handle unauthorized responses
  const handleUnauthorized = (response) => {
    if (response.status === 401) {
      setError('Your session has expired. Please log in again.');

      sessionStorage.removeItem('googleIdToken');

      setIdToken(null);
      setCurrentUser(null);
      setGames([]);
      setDevelopers([]);

      resetForm();

      return true;
    }

    if (response.status === 403) {
      setError('You do not have permission to perform this action.');
      return true;
    }

    return false;
  };

  // Load developers
  const loadDevelopers = async () => {
    if (!idToken) {
      setDevelopers([]);
      return;
    }

    try {
      const response = await fetch(DEVELOPER_API_URL, {
        headers: authHeaders()
      });

      if (handleUnauthorized(response)) return;

      if (!response.ok) {
        throw new Error(
            `Failed to load developers: HTTP ${response.status}`
        );
      }

      const data = await response.json();
      setDevelopers(data);

    } catch (err) {
      console.error('Error loading developers:', err);
      setError('Unable to load developers.');
    }
  };

  // Load games
  const loadGames = async () => {
    if (!idToken) {
      setGames([]);
      return;
    }

    try {
      const response = await fetch(API_URL, {
        headers: authHeaders()
      });

      if (handleUnauthorized(response)) return;

      if (!response.ok) {
        throw new Error(
            `Failed to load games: HTTP ${response.status}`
        );
      }

      const data = await response.json();

      setGames(data);
      setError('');

    } catch (err) {
      console.error('Error loading games:', err);

      setError(
          'Unable to load games. Check that the backend is running.'
      );
    }
  };


  // Restore profile and load data after Google login
  useEffect(() => {
    if (!idToken) {
      setGames([]);
      setDevelopers([]);
      setCurrentUser(null);
      return;
    }

    let cancelled = false;

    const initializeAccount = async () => {
      try {
        const response = await fetch(`${USER_API_URL}/me`, {
          headers: {
            Authorization: `Bearer ${idToken}`
          }
        });

        if (cancelled) return;

        if (handleUnauthorized(response)) return;

        if (response.status === 404) {
          // A token is not enough: the account must exist in PostgreSQL.
          sessionStorage.removeItem('googleIdToken');
          setIdToken(null);
          setCurrentUser(null);
          setError('No registered account found. Please sign up first.');
          return;
        }

        if (!response.ok) {
          throw new Error(
              `Failed to load user profile: HTTP ${response.status}`
          );
        }

        const user = await response.json();

        if (cancelled) return;

        setCurrentUser(user);

        await Promise.all([
          loadGames(),
          loadDevelopers()
        ]);

      } catch (err) {
        if (cancelled) return;

        console.error('Account initialization error:', err);
        setError('Unable to load your user profile.');
      }
    };

    initializeAccount();

    return () => {
      cancelled = true;
    };
  }, [idToken]);

  // The server also enforces ADMIN access with @PreAuthorize.
  const loadDashboardStats = async () => {
    if (!idToken || currentUser?.role !== 'ADMIN') return;

    setDashboardLoading(true);
    setDashboardError('');

    try {
      const response = await fetch(ADMIN_DASHBOARD_API_URL, {
        headers: { Authorization: `Bearer ${idToken}` }
      });

      if (response.status === 401) {
        handleUnauthorized(response);
        return;
      }
      if (response.status === 403) {
        setDashboardStats(null);
        setDashboardError('Your account does not have permission to view dashboard statistics.');
        return;
      }
      if (!response.ok) {
        throw new Error(`Dashboard API returned HTTP ${response.status}`);
      }

      const stats = await response.json();
      setDashboardStats(stats);
    } catch (err) {
      console.error('Failed to load admin dashboard:', err);
      setDashboardError('Unable to load dashboard statistics. Check that Spring Boot is running.');
    } finally {
      setDashboardLoading(false);
    }
  };

  // Load dashboard statistics once an ADMIN profile has been verified.
  useEffect(() => {
    if (!idToken || currentUser?.role !== 'ADMIN') {
      setDashboardStats(null);
      setDashboardError('');
      setDashboardLoading(false);
      return;
    }

    let cancelled = false;
    setDashboardLoading(true);
    setDashboardError('');

    fetch(ADMIN_DASHBOARD_API_URL, {
      headers: { Authorization: `Bearer ${idToken}` }
    })
        .then(async (response) => {
          if (!response.ok) {
            throw new Error(`Dashboard API returned HTTP ${response.status}`);
          }
          return response.json();
        })
        .then((stats) => {
          if (!cancelled) setDashboardStats(stats);
        })
        .catch((err) => {
          if (!cancelled) {
            console.error('Admin dashboard request failed:', err);
            setDashboardError('Unable to load admin dashboard statistics.');
          }
        })
        .finally(() => {
          if (!cancelled) setDashboardLoading(false);
        });

    return () => { cancelled = true; };
  }, [idToken, currentUser?.role]);

  // Find existing developer or create a new one
  const resolveDeveloperId = async () => {
    const name = newDeveloperName.trim();

    if (!name) {
      setError('Please enter a developer name.');
      return null;
    }

    // Check whether developer already exists
    const existingDeveloper = developers.find(
        (developer) =>
            String(developer.name ?? '').trim().toLowerCase() ===
            name.toLowerCase()
    );

    if (existingDeveloper) {
      return existingDeveloper.id;
    }

    // Create new developer
    const response = await fetch(DEVELOPER_API_URL, {
      method: 'POST',
      headers: {
        ...authHeaders(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name })
    });

    if (handleUnauthorized(response)) {
      return null;
    }

    if (!response.ok) {
      throw new Error(
          `Failed to create developer: HTTP ${response.status}`
      );
    }

    const newDeveloper = await response.json();

    setDevelopers((current) => [...current, newDeveloper]);

    return newDeveloper.id;
  };

  // Create or update game
  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!idToken) {
      setError('Please log in with Google first.');
      return;
    }

    try {
      // Resolve developer name into a developer ID
      const resolvedDeveloperId = await resolveDeveloperId();

      if (resolvedDeveloperId === null) {
        return;
      }

      const game = {
        title,
        genre,
        rating: Number(rating),
        developerId: Number(resolvedDeveloperId)
      };

      const url = editingId
          ? `${API_URL}/${editingId}`
          : API_URL;

      const method = editingId ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          ...authHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(game)
      });

      if (handleUnauthorized(response)) return;

      if (!response.ok) {
        throw new Error(
            `Failed to save game: HTTP ${response.status}`
        );
      }

      resetForm();
      setError('');

      await loadGames();
      if (currentUser?.role === 'ADMIN') await loadDashboardStats();

    } catch (err) {
      console.error('Error saving game:', err);
      setError('Unable to save the game.');
    }
  };

  // Edit game
  const handleEdit = (game) => {
    setEditingId(game.id);

    setTitle(game.title);
    setGenre(game.genre);
    setRating(String(game.rating));

    // Restore developer name
    const currentDeveloperId =
        game.developerId ?? game.developer?.id;

    const developer = developers.find(
        (item) =>
            String(item.id) === String(currentDeveloperId)
    );

    setNewDeveloperName(
        game.developer?.name ?? developer?.name ?? ''
    );

    setError('');
  };

  // Delete game
  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this game?')) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/${id}`, {
        method: 'DELETE',
        headers: authHeaders()
      });

      if (response.status === 401) {
        handleUnauthorized(response);

        window.alert(
            'Your session has expired. Please log in again.'
        );

        return;
      }

      if (response.status === 403) {
        const message = "You don't have permission to delete games.";

        setError(message);
        window.alert(message);

        return;
      }

      if (!response.ok) {
        throw new Error(
            `Failed to delete game: HTTP ${response.status}`
        );
      }

      setError('');

      await loadGames();
      if (currentUser?.role === 'ADMIN') await loadDashboardStats();

      window.alert('Game deleted successfully.');

    } catch (err) {
      console.error('Error deleting game:', err);

      setError('Unable to delete the game. Please try again.');

      window.alert('Unable to delete the game. Please try again.');
    }
  };


  // The Google credential is validated by Spring Security on the backend.
  // Sign Up creates a new account; Sign In looks up an existing account.
  const handleGoogleAuth = async (credentialResponse, mode) => {
    if (mode === 'signup' && !signupConsent) {
      setError('Please agree to the profile-sharing consent before signing up.');
      return;
    }
    const token = credentialResponse.credential;

    if (!token) {
      setError('Google did not return an ID token.');
      return;
    }

    setAuthBusy(true);
    setError('');

    try {
      const isSignup = mode === 'signup';
      const response = await fetch(
          isSignup ? `${USER_API_URL}/signup` : `${USER_API_URL}/me`,
          {
            method: isSignup ? 'POST' : 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
              ...(isSignup ? { 'Content-Type': 'application/json' } : {})
            },
            ...(isSignup ? { body: JSON.stringify({
                consentAccepted: signupConsent,
                consentVersion: CONSENT_VERSION
              }) } : {})
          }
      );

      if (isSignup && response.status === 400) {
        setError('Registration consent is required. Please review and accept the consent statement.');
        return;
      }

      if (isSignup && response.status === 403) {
        setError('A verified Google account is required.');
        return;
      }

      if (isSignup && response.status === 409) {
        // Backend rejected duplicate registration. Return to the login screen.
        setShowSignupConsent(false);
        setSignupConsent(false);
        setSignupNotice('This Google account is already registered. Please use Login below.');
        setError('');
        return;
      }

      if (!isSignup && response.status === 404) {
        setError('User has not signed up yet. Please sign up first.');
        return;
      }

      if (response.status === 401) {
        setError('Google authentication failed or expired. Please try again.');
        return;
      }

      if (response.status === 403) {
        setError('A verified Google account is required.');
        return;
      }

      if (!response.ok) {
        console.error('Authentication API error:', response.status, await response.text());
        setError(`Unable to ${isSignup ? 'sign up' : 'log in'}. Please try again.`);
        return;
      }

      const user = await response.json();

      // Show a confirmation page for newly created accounts before entering Game Manager.
      if (isSignup) {
        setSignupConfirmation({ user, token });
        setShowSignupConsent(false);
        setSignupNotice('');
        setSignupConsent(false);
        setError('');
        return;
      }

      // Sign In: only establish a session after the backend confirms success.
      sessionStorage.setItem('googleIdToken', token);
      setCurrentUser(user);
      setIdToken(token);
      setError('');
    } catch (err) {
      console.error('Google authentication error:', err);
      setError('Unable to connect to the backend. Check that Spring Boot is running.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignup = (credentialResponse) =>
      handleGoogleAuth(credentialResponse, 'signup');

  const handleGoogleSignIn = (credentialResponse) =>
      handleGoogleAuth(credentialResponse, 'signin');

  const handleContinueAfterSignup = () => {
    if (!signupConfirmation) return;
    const { user, token } = signupConfirmation;
    sessionStorage.setItem('googleIdToken', token);
    setCurrentUser(user);
    setSignupConfirmation(null);
    setSignupNotice('');
    setShowSignupConsent(false);
    setIdToken(token);
    setError('');
  };


  // Logout

  const handleLogout = () => {
    googleLogout();

    sessionStorage.removeItem('googleIdToken');

    setIdToken(null);
    setCurrentUser(null);
    setGames([]);
    setDevelopers([]);
    setDashboardStats(null);
    setDashboardError('');
    setDashboardLoading(false);

    setError('');
    setSearch('');
    setSignupConfirmation(null);
    setSignupNotice('');
    setShowSignupConsent(false);
    setSignupConsent(false);

    resetForm();
  };


  // Search games
  const filteredGames = games.filter((game) =>
      String(game.title ?? '').toLowerCase().includes(search.toLowerCase()) ||
      String(game.genre ?? '').toLowerCase().includes(search.toLowerCase())
  );

  // Sort games
  const sortedGames = [...filteredGames].sort((a, b) => {
    if (sortBy === 'title') {
      return a.title.localeCompare(b.title);
    }

    if (sortBy === 'genre') {
      return a.genre.localeCompare(b.genre);
    }

    if (sortBy === 'rating-high') {
      return Number(b.rating) - Number(a.rating);
    }

    if (sortBy === 'rating-low') {
      return Number(a.rating) - Number(b.rating);
    }

    return 0;
  });

  // Main UI
  return (
      <div className="app">

        <header className="header">
          <div>
            <h1>🎮 Game Manager</h1>
            <p>Manage your game collection</p>
          </div>


          <div className="auth-section">
            {idToken && (
                <>
                  {currentUser && (
                      <div className="user-profile">
                        {currentUser.avatarUrl && (
                            <img
                                src={currentUser.avatarUrl}
                                alt="Google profile avatar"
                                className="user-avatar"
                                referrerPolicy="no-referrer"
                            />
                        )}

                        <div className="user-details">
                          <strong>
                            {currentUser.fullName || currentUser.email}
                          </strong>

                          <span>{currentUser.email}</span>

                          <span className="user-role">
              {currentUser.role}
            </span>
                        </div>
                      </div>
                  )}

                  <button type="button" onClick={handleLogout}>
                    Sign Out
                  </button>
                </>
            )}
          </div>

        </header>

        <main className="container">

          {error && (
              <div role="alert" className="error-message">
                {error}
              </div>
          )}

          {!idToken ? (
              signupConfirmation ? (
                  <section className="form-card gm-auth-card gm-confirmation" aria-label="Registration successful">
                    <div className="gm-success-icon" aria-hidden="true">✓</div>
                    <h2>Account Created!</h2>
                    <p className="gm-success-intro">Your Google account has been registered successfully.</p>

                    {signupConfirmation.user.avatarUrl && (
                        <img
                            src={signupConfirmation.user.avatarUrl}
                            alt="Your Google profile avatar"
                            className="gm-success-avatar"
                            referrerPolicy="no-referrer"
                        />
                    )}

                    <div className="gm-confirmation-details">
                      <div className="gm-detail-row">
                        <span>Account</span>
                        <strong>{signupConfirmation.user.fullName || signupConfirmation.user.email}</strong>
                      </div>
                      <div className="gm-detail-row">
                        <span>Email</span>
                        <strong>{signupConfirmation.user.email}</strong>
                      </div>
                      <div className="gm-detail-row">
                        <span>Role</span>
                        <strong className="gm-role-pill">{signupConfirmation.user.role}</strong>
                      </div>
                      <div className="gm-detail-row">
                        <span>Registration</span>
                        <strong className="gm-confirmed-status">✓ Successful</strong>
                      </div>
                    </div>

                    <div className="gm-automatic-profile-info">
                      <strong>✓ Profile automatically set up</strong>
                      <p>Your account profile has been automatically filled using available Google account details, including your name, email address, and profile picture when provided.</p>
                    </div>
                    <p className="gm-auth-note">Your profile is saved in Game Manager. Next time, use Login.</p>
                    <button className="primary-button" type="button" onClick={handleContinueAfterSignup}>
                      Go to Home Screen
                    </button>
                  </section>
              ) : (
                  showSignupConsent ? (
                      <section
                          className="form-card gm-auth-card"
                          aria-label="Google registration permission"
                          style={{
                            width: '100%', maxWidth: 500, margin: '48px auto',
                            padding: '36px 32px', boxSizing: 'border-box',
                            border: '1px solid #e5e7eb', borderRadius: 18,
                            boxShadow: '0 12px 38px rgba(24, 32, 50, 0.08)'
                          }}
                      >
                        <button
                            type="button"
                            onClick={() => {
                              setShowSignupConsent(false);
                              setSignupConsent(false);
                              setError('');
                            }}
                            style={{
                              padding: '8px 0', marginBottom: 22, border: 0,
                              background: 'transparent', color: '#713755',
                              fontSize: 14, fontWeight: 600, cursor: 'pointer'
                            }}
                        >
                          ← Back to login
                        </button>
                        <div style={{ textAlign: 'center' }}>
                          <div aria-hidden="true" style={{
                            width: 54, height: 54, display: 'grid', placeItems: 'center',
                            background: '#f3f0f6', borderRadius: 16,
                            margin: '0 auto 18px', fontSize: 26
                          }}>🔒</div>
                          <h2 style={{ margin: '0 0 9px', fontSize: 25 }}>
                            Google profile permission
                          </h2>
                          <p style={{ color: '#667085', lineHeight: 1.6, fontSize: 14, margin: '0 0 22px' }}>
                            Please review how Game Manager will use your Google details before creating your account.
                          </p>
                        </div>
                        <div className="gm-consent-panel">
                          <h4>Information used for registration</h4>
                          <p>With your agreement, Game Manager will use and store these available Google details:</p>
                          <ul>
                            <li>Unique Google account identifier and verified email</li>
                            <li>First name, last name and full name</li>
                            <li>Profile picture, when available</li>
                            <li>Profile link and language/locale, when available</li>
                          </ul>
                          <p>This information is stored in the application's PostgreSQL database to set up your profile and assign an initial access role.</p>
                          <label className="gm-consent-choice">
                            <input
                                type="checkbox"
                                checked={signupConsent}
                                onChange={(event) => {
                                  setSignupConsent(event.target.checked);
                                  setError('');
                                }}
                            />
                            <span>
                            I agree to Game Manager using and storing my available Google profile details for registration.
                          </span>
                          </label>
                        </div>
                        {signupConsent ? (
                            <div className="gm-consent-google" style={{
                              display: 'flex', flexDirection: 'column', alignItems: 'center'
                            }}>
                              <p style={{ fontSize: 13, color: '#667085', textAlign: 'center' }}>
                                Consent accepted. Continue with Google to create your account.
                              </p>
                              <GoogleLogin
                                  key="signup-consented"
                                  text="signup_with"
                                  width="320"
                                  onSuccess={handleGoogleSignup}
                                  onError={() => setError('Google Sign-Up failed. Please retry.')}
                              />
                            </div>
                        ) : (
                            <p className="gm-consent-disabled" role="status" style={{ textAlign: 'center' }}>
                              Accept the consent statement to continue with Google.
                            </p>
                        )}
                        {authBusy && <p role="status">Checking your Google account...</p>}
                      </section>
                  ) : (
                      <section
                          className="form-card gm-auth-card"
                          aria-label="Google authentication"
                          style={{
                            width: '100%', maxWidth: 500, margin: '48px auto', padding: '36px 32px',
                            boxSizing: 'border-box', textAlign: 'center',
                            border: '1px solid #e5e7eb', borderRadius: 18,
                            boxShadow: '0 12px 38px rgba(24, 32, 50, 0.08)'
                          }}
                      >
                        <h2 style={{ margin: '0 0 12px', fontSize: 27, lineHeight: 1.25, fontWeight: 700 }}>
                          Welcome to Game Manager
                        </h2>
                        <p style={{ margin: '0 auto 28px', color: '#667085', lineHeight: 1.6, maxWidth: 350, fontSize: 14 }}>
                          Sign up or log in securely using your Google account.
                        </p>
                        {signupNotice && (
                            <div role="status" style={{
                              margin: '0 auto 22px', maxWidth: 360, padding: '13px 16px',
                              borderRadius: 10, background: '#fff7e9',
                              border: '1px solid #f3d49a', color: '#754b17',
                              fontSize: 14, lineHeight: 1.5
                            }}>
                              <strong>Account already exists.</strong>
                              <div>{signupNotice}</div>
                            </div>
                        )}
                        <div style={{ borderTop: '1px solid #eceef2', paddingTop: 22 }}>
                          <p style={{ margin: '0 0 26px', color: '#344054', fontWeight: 650, fontSize: 15 }}>
                            Continue using Google
                          </p>
                          <div style={{ margin: '0 auto', maxWidth: 320 }}>
                            <h3 style={{ margin: '0 0 6px', fontSize: 17, lineHeight: 1.4 }}>
                              New to Game Manager?
                            </h3>
                            <p style={{ margin: '0 0 16px', color: '#667085', fontSize: 14, lineHeight: 1.5 }}>
                              Create your account to get started.
                            </p>
                            <button
                                type="button"
                                disabled={authBusy}
                                onClick={() => {
                                  setShowSignupConsent(true);
                                  setSignupConsent(false);
                                  setSignupNotice('');
                                  setError('');
                                }}
                                style={{
                                  width: '100%', height: 44, padding: '0 16px',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  borderRadius: 7, background: '#713755', border: '1px solid #713755',
                                  color: '#ffffff', fontSize: 15, fontWeight: 600,
                                  cursor: authBusy ? 'not-allowed' : 'pointer', boxSizing: 'border-box'
                                }}
                            >
                              Sign Up
                            </button>
                            <p style={{ margin: '12px 0 0', color: '#98a2b3', fontSize: 12, lineHeight: 1.5 }}>
                              Review profile-sharing consent before registering.
                            </p>
                          </div>
                          <div role="separator" style={{
                            display: 'flex', alignItems: 'center', gap: 14,
                            margin: '28px auto', maxWidth: 320
                          }}>
                            <span style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
                            <span style={{ color: '#98a2b3', fontSize: 12, fontWeight: 600, letterSpacing: 1 }}>OR</span>
                            <span style={{ flex: 1, height: 1, background: '#e5e7eb' }} />
                          </div>
                          <div style={{ maxWidth: 320, margin: '0 auto' }}>
                            <h3 style={{ margin: '0 0 6px', fontSize: 17, lineHeight: 1.4 }}>
                              Already have an account? Login below.
                            </h3>
                            <p style={{ margin: '0 0 16px', color: '#667085', fontSize: 14, lineHeight: 1.5 }}>
                              Access your existing game collection securely.
                            </p>
                            <div style={{ display: 'flex', justifyContent: 'center' }}>
                              <GoogleLogin
                                  key="signin"
                                  text="signin_with"
                                  width="320"
                                  onSuccess={handleGoogleSignIn}
                                  onError={() => setError('Google Login failed. Please retry.')}
                              />
                            </div>
                          </div>
                        </div>
                        {authBusy && <p role="status">Checking your Google account...</p>}
                      </section>
                  )
              )
          ) : (
              <>

                {/* ADMIN dashboard: shown only for registered ADMIN accounts. */}
                {currentUser?.role === 'ADMIN' && (
                    <section className="form-card" aria-label="Admin Dashboard"
                             style={{ marginBottom: 26, padding: '26px 28px' }}>
                      <div style={{
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        flexWrap: 'wrap', gap: 16, marginBottom: 20
                      }}>
                        <div>
                          <div style={{
                            display: 'inline-block', padding: '5px 10px', borderRadius: 99,
                            background: '#f3e8ef', color: '#713755',
                            fontSize: 11, fontWeight: 700, letterSpacing: 1,
                            marginBottom: 10
                          }}>ADMIN OVERVIEW</div>
                          <h2 style={{ margin: '0 0 6px', fontSize: 24 }}>Dashboard</h2>
                          <p style={{ margin: 0, color: '#667085', fontSize: 14 }}>
                            Live statistics from your PostgreSQL database.
                          </p>
                        </div>
                        <button type="button" onClick={loadDashboardStats}
                                disabled={dashboardLoading}
                                style={{
                                  padding: '10px 16px', border: '1px solid #dacbd5',
                                  borderRadius: 9, background: '#fff', color: '#713755',
                                  fontWeight: 600, cursor: dashboardLoading ? 'wait' : 'pointer'
                                }}>
                          {dashboardLoading ? 'Refreshing...' : '↻ Refresh stats'}
                        </button>
                      </div>

                      {dashboardError && (
                          <p role="alert" style={{ color: '#a4262c', fontSize: 14 }}>
                            {dashboardError}
                          </p>
                      )}
                      <div style={{
                        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                        gap: 16
                      }}>
                        {[
                          { label: 'Registered Users', value: dashboardStats?.totalUsers, icon: '👥' },
                          { label: 'Total Games', value: dashboardStats?.totalGames, icon: '🎮' },
                          { label: 'Developers', value: dashboardStats?.totalDevelopers, icon: '💻' },
                          { label: 'Average Rating', value: dashboardStats ? `${Number(dashboardStats.averageRating ?? 0).toFixed(1)} / 10` : undefined, icon: '⭐' }
                        ].map((item) => (
                            <div key={item.label} style={{
                              padding: '20px 18px', borderRadius: 14,
                              border: '1px solid #e9e3e9', background: '#fcfafc'
                            }}>
                              <span aria-hidden="true" style={{ fontSize: 23 }}>{item.icon}</span>
                              <div style={{
                                fontSize: 32, fontWeight: 750, color: '#713755',
                                lineHeight: 1.3, marginTop: 8
                              }}>
                                {dashboardStats ? item.value : (dashboardLoading ? '…' : '—')}
                              </div>
                              <div style={{ color: '#667085', fontSize: 13, marginTop: 4 }}>
                                {item.label}
                              </div>
                            </div>
                        ))}
                      </div>

                      {/* Genre breakdown from the admin dashboard API. */}
                      <div className="gm-genre-section" style={{
                        marginTop: 26, padding: '22px 24px', background: '#ffffff',
                        border: '1px solid #e5e7eb', borderRadius: 14
                      }}>
                        <h3 style={{ margin: '0 0 6px', fontSize: 20, color: '#222' }}>
                          Games by Genre
                        </h3>
                        <p style={{ margin: '0 0 22px', color: '#667085', fontSize: 14 }}>
                          Distribution of games across different genres.
                        </p>

                        {dashboardLoading && !dashboardStats ? (
                            <p role="status" style={{ color: '#667085' }}>Loading genre statistics...</p>
                        ) : (dashboardStats?.genreStatistics ?? []).length === 0 ? (
                            <p style={{ color: '#667085' }}>
                              {dashboardStats ? 'No genre statistics available yet.' : 'Genre statistics are unavailable.'}
                            </p>
                        ) : (
                            <div className="gm-genre-list" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                              {dashboardStats.genreStatistics.map((item, index) => {
                                const count = Number(item.totalGames) || 0;
                                const total = Number(dashboardStats.totalGames) || 0;
                                const percentage = total > 0 ? Math.min(100, (count / total) * 100) : 0;
                                return (
                                    <div className="gm-genre-item" key={`${item.genre ?? 'Unknown'}-${index}`}>
                                      <div className="gm-genre-info" style={{
                                        display: 'flex', justifyContent: 'space-between',
                                        alignItems: 'center', gap: 12, marginBottom: 8, fontSize: 14
                                      }}>
                                        <span>{item.genre || 'Unspecified'}</span>
                                        <strong style={{ color: '#713755' }}>
                                          {count} {count === 1 ? 'game' : 'games'}
                                        </strong>
                                      </div>
                                      <div className="gm-genre-track" role="progressbar"
                                           aria-label={`${item.genre || 'Unspecified'} games`}
                                           aria-valuenow={count} aria-valuemin={0} aria-valuemax={total}
                                           style={{ width: '100%', height: 10, background: '#f1e9ef', borderRadius: 10, overflow: 'hidden' }}>
                                        <div className="gm-genre-fill" style={{
                                          width: `${percentage}%`, height: '100%',
                                          background: '#713755', borderRadius: 10,
                                          transition: 'width 0.3s ease'
                                        }} />
                                      </div>
                                    </div>
                                );
                              })}
                            </div>
                        )}
                      </div>

                      {/* Recent account registrations, available only to ADMIN. */}
                      <div className="gm-recent-registrations" style={{
                        marginTop: 24, padding: '22px 24px', background: '#ffffff',
                        border: '1px solid #e5e7eb', borderRadius: 14
                      }}>
                        <h3 style={{ margin: '0 0 6px', fontSize: 20, color: '#222' }}>
                          Recent Registrations
                        </h3>
                        <p style={{ margin: '0 0 20px', color: '#667085', fontSize: 14 }}>
                          The five most recently registered accounts.
                        </p>

                        {dashboardLoading && !dashboardStats ? (
                            <p role="status" style={{ color: '#667085' }}>
                              Loading recent registrations...
                            </p>
                        ) : !dashboardStats ? (
                            <p style={{ color: '#667085' }}>
                              Recent registrations are currently unavailable.
                            </p>
                        ) : !Array.isArray(dashboardStats.recentRegistrations) ? (
                            <p style={{ color: '#667085' }}>
                              Registration data is not available from the dashboard API.
                            </p>
                        ) : dashboardStats.recentRegistrations.length === 0 ? (
                            <p style={{ color: '#667085' }}>
                              No recent registrations found.
                            </p>
                        ) : (
                            <div className="gm-registrations-table-wrapper" style={{ overflowX: 'auto' }}>
                              <table className="gm-registrations-table" style={{
                                width: '100%', borderCollapse: 'collapse', textAlign: 'left'
                              }}>
                                <thead>
                                <tr>
                                  {['User', 'Role', 'Registration Date'].map((heading) => (
                                      <th key={heading} scope="col" style={{
                                        padding: '13px 12px', borderBottom: '1px solid #e5e7eb',
                                        color: '#667085', fontWeight: 600, fontSize: 13,
                                        whiteSpace: 'nowrap'
                                      }}>
                                        {heading}
                                      </th>
                                  ))}
                                </tr>
                                </thead>
                                <tbody>
                                {dashboardStats.recentRegistrations.map((user, index) => (
                                    <tr key={`${user.email ?? 'registration'}-${index}`}>
                                      <td style={{
                                        padding: '14px 12px', borderBottom: '1px solid #e5e7eb',
                                        fontSize: 14
                                      }}>
                                        <strong style={{ display: 'block', color: '#222' }}>
                                          {user.fullName || 'Unnamed User'}
                                        </strong>
                                        <span style={{
                                          display: 'block', marginTop: 4, color: '#667085',
                                          fontSize: 12, overflowWrap: 'anywhere'
                                        }}>
                                             {user.email || 'Email unavailable'}
                                           </span>
                                      </td>
                                      <td style={{
                                        padding: '14px 12px', borderBottom: '1px solid #e5e7eb',
                                        fontSize: 14
                                      }}>
                                        <span className="gm-role-pill">{user.role || 'UNKNOWN'}</span>
                                      </td>
                                      <td style={{
                                        padding: '14px 12px', borderBottom: '1px solid #e5e7eb',
                                        fontSize: 14, whiteSpace: 'nowrap', color: '#344054'
                                      }}>
                                        {user.createdAt && !Number.isNaN(new Date(user.createdAt).getTime())
                                            ? new Date(user.createdAt).toLocaleString('en-MY', {
                                              timeZone: 'Asia/Kuala_Lumpur',
                                              day: '2-digit', month: 'short', year: 'numeric',
                                              hour: '2-digit', minute: '2-digit'
                                            })
                                            : 'N/A'}
                                      </td>
                                    </tr>
                                ))}
                                </tbody>
                              </table>
                            </div>
                        )}
                      </div>

                      {/* Recent activity events from the ADMIN-only dashboard API. */}
                      <div className="gm-recent-activity" style={{
                        marginTop: 24, padding: '22px 24px', background: '#ffffff',
                        border: '1px solid #e5e7eb', borderRadius: 14
                      }}>
                        <h3 style={{ margin: '0 0 6px', fontSize: 20, color: '#222' }}>
                          Recent Activity
                        </h3>
                        <p style={{ margin: '0 0 20px', color: '#667085', fontSize: 14 }}>
                          The ten latest recorded actions in Game Manager.
                        </p>

                        {dashboardLoading && !dashboardStats ? (
                            <p role="status" style={{ color: '#667085' }}>Loading recent activity...</p>
                        ) : !dashboardStats ? (
                            <p style={{ color: '#667085' }}>Recent activity is currently unavailable.</p>
                        ) : !Array.isArray(dashboardStats.recentActivities) ? (
                            <p style={{ color: '#667085' }}>Activity data is not available from the dashboard API.</p>
                        ) : dashboardStats.recentActivities.length === 0 ? (
                            <p style={{ color: '#667085' }}>No activities have been recorded yet.</p>
                        ) : (
                            <div style={{ overflowX: 'auto' }}>
                              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                                <thead>
                                <tr>
                                  {['Action', 'Performed By', 'Entity', 'Date & Time'].map((heading) => (
                                      <th key={heading} scope="col" style={{
                                        padding: '13px 12px', borderBottom: '1px solid #e5e7eb',
                                        color: '#667085', fontWeight: 600, fontSize: 13,
                                        whiteSpace: 'nowrap'
                                      }}>
                                        {heading}
                                      </th>
                                  ))}
                                </tr>
                                </thead>
                                <tbody>
                                {dashboardStats.recentActivities.map((activity, index) => {
                                  const actionLabels = {
                                    GAME_CREATED: 'Game Created',
                                    GAME_UPDATED: 'Game Updated',
                                    GAME_DELETED: 'Game Deleted',
                                    USER_REGISTERED: 'User Registered'
                                  };
                                  const actionLabel = actionLabels[activity.action] ||
                                      String(activity.action || 'Unknown Action').replaceAll('_', ' ');
                                  const date = activity.createdAt ? new Date(activity.createdAt) : null;
                                  return (
                                      <tr key={activity.id ?? `activity-${index}`}>
                                        <td style={{
                                          padding: '14px 12px', borderBottom: '1px solid #e5e7eb',
                                          fontSize: 14, fontWeight: 600, color: '#713755',
                                          whiteSpace: 'nowrap'
                                        }}>
                                          {actionLabel}
                                        </td>
                                        <td style={{
                                          padding: '14px 12px', borderBottom: '1px solid #e5e7eb',
                                          fontSize: 13, color: '#344054', overflowWrap: 'anywhere'
                                        }}>
                                          {activity.performedBy || 'Unknown user'}
                                        </td>
                                        <td style={{
                                          padding: '14px 12px', borderBottom: '1px solid #e5e7eb',
                                          fontSize: 13, color: '#344054', whiteSpace: 'nowrap'
                                        }}>
                                          {activity.entityType || 'Unknown'}
                                          {activity.entityId != null ? ` #${activity.entityId}` : ''}
                                        </td>
                                        <td style={{
                                          padding: '14px 12px', borderBottom: '1px solid #e5e7eb',
                                          fontSize: 13, color: '#344054', whiteSpace: 'nowrap'
                                        }}>
                                          {date && !Number.isNaN(date.getTime())
                                              ? date.toLocaleString('en-MY', {
                                                timeZone: 'Asia/Kuala_Lumpur',
                                                day: '2-digit', month: 'short', year: 'numeric',
                                                hour: '2-digit', minute: '2-digit'
                                              })
                                              : 'N/A'}
                                        </td>
                                      </tr>
                                  );
                                })}
                                </tbody>
                              </table>
                            </div>
                        )}
                      </div>
                    </section>
                )}

                {/* Add / Edit Game Form */}
                <section className="form-card">

                  <h2>
                    {editingId ? 'Edit Game' : 'Add New Game'}
                  </h2>

                  <form onSubmit={handleSubmit}>

                    <div className="form-group">
                      <label htmlFor="game-title">Game Title</label>

                      <input
                          id="game-title"
                          type="text"
                          placeholder="Enter game title"
                          value={title}
                          onChange={(event) =>
                              setTitle(event.target.value)
                          }
                          required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="game-genre">Genre</label>

                      <input
                          id="game-genre"
                          type="text"
                          placeholder="e.g. Action, RPG, Strategy"
                          value={genre}
                          onChange={(event) =>
                              setGenre(event.target.value)
                          }
                          required
                      />
                    </div>

                    {/* Developer Text Input */}
                    <div className="form-group">
                      <label htmlFor="game-developer">
                        Developer
                      </label>

                      <input
                          id="game-developer"
                          type="text"
                          placeholder="Enter developer name"
                          value={newDeveloperName}
                          onChange={(event) =>
                              setNewDeveloperName(event.target.value)
                          }
                          required
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor="game-rating">Rating</label>

                      <input
                          id="game-rating"
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          placeholder="Number between 0 - 10"
                          value={rating}
                          onChange={(event) =>
                              setRating(event.target.value)
                          }
                          required
                      />
                    </div>

                    <div className="form-buttons">

                      <button
                          className="primary-button"
                          type="submit"
                      >
                        {editingId ? 'Update Game' : 'Add Game'}
                      </button>

                      {editingId && (
                          <button
                              className="secondary-button"
                              type="button"
                              onClick={resetForm}
                          >
                            Cancel
                          </button>
                      )}

                    </div>

                  </form>
                </section>

                {/* Games Section */}
                <section className="games-section">

                  <div className="section-header">

                    <h2>Your Games</h2>

                    <input
                        className="search-input"
                        type="text"
                        placeholder="Search games..."
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                    />

                    <select
                        className="sort-select"
                        value={sortBy}
                        onChange={(event) =>
                            setSortBy(event.target.value)
                        }
                    >
                      <option value="title">Sort: Title</option>
                      <option value="genre">Sort: Genre</option>
                      <option value="rating-high">Highest Rating</option>
                      <option value="rating-low">Lowest Rating</option>
                    </select>

                    <span className="game-count">
                  {filteredGames.length}{' '}
                      {filteredGames.length === 1 ? 'Game' : 'Games'}
                </span>

                  </div>

                  {games.length === 0 ? (
                      <div className="empty-state">
                        <h3>No games yet</h3>
                        <p>
                          Add your first game using the form above.
                        </p>
                      </div>

                  ) : filteredGames.length === 0 ? (
                      <div className="empty-state">
                        <h3>No matching games</h3>
                        <p>Try another search term.</p>
                      </div>

                  ) : (
                      <div className="games-grid">

                        {sortedGames.map((game) => (
                            <div className="game-card" key={game.id}>

                              <div className="game-info">

                                <h3>{game.title}</h3>

                                <span className="genre">
                          {game.genre}
                        </span>

                                <div className="rating">
                                  ⭐ {game.rating} / 10
                                </div>

                              </div>

                              <div className="card-buttons">

                                <button
                                    className="edit-button"
                                    type="button"
                                    onClick={() => handleEdit(game)}
                                >
                                  Edit
                                </button>


                                {currentUser?.role === 'ADMIN' && (
                                    <button
                                        className="delete-button"
                                        type="button"
                                        onClick={() => handleDelete(game.id)}
                                    >
                                      Delete
                                    </button>
                                )}

                              </div>

                            </div>
                        ))}

                      </div>
                  )}

                </section>

              </>
          )}

        </main>

      </div>


  );
}

export default App;