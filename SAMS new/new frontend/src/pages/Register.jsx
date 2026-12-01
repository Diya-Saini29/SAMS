import { useState } from 'react';
import { Plane } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

// Public sign-up — always creates a PASSENGER account (backend enforces this)
export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.password.length < 6) return setError('Password must be at least 6 characters.');
    if (form.password !== form.confirm) return setError('Passwords do not match.');

    setLoading(true);
    try {
      await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      navigate('/journeys', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-art">
        <div className="login-brand">
          <div className="brand-mark"><Plane size={28} /></div>
          <b>SAMS</b>
        </div>
        <h1>Your journey,<br />your updates.</h1>
        <p>Register your flights and get alerts about your own journey and bags.</p>
      </div>

      <div className="login-side">
        <form className="login-card card" onSubmit={handleSubmit}>
          <div className="login-brand mobile-only">
            <div className="brand-mark"><Plane size={25} /></div>
            <b>SAMS</b>
          </div>

          <h2>Create passenger account</h2>
          <p>Staff accounts are created by the administrator.</p>

          {error && <div className="error-box">{error}</div>}

          <label>Full name<input required value={form.name} onChange={update('name')} placeholder="Your name" /></label>
          <label>Email<input required type="email" value={form.email} onChange={update('email')} placeholder="you@example.com" autoComplete="email" /></label>
          <label>Password<input required type="password" value={form.password} onChange={update('password')} placeholder="At least 6 characters" autoComplete="new-password" /></label>
          <label>Confirm password<input required type="password" value={form.confirm} onChange={update('confirm')} autoComplete="new-password" /></label>

          <button type="submit" disabled={loading} className="login-button">
            {loading ? 'Creating account…' : 'Create account'}
          </button>

          <small className="login-links">
            Already have an account? <Link to="/login">Sign in</Link> · <Link to="/public">Flight board</Link>
          </small>
        </form>
      </div>
    </div>
  );
}