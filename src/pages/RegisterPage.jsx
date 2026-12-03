import React, { useState } from 'react';
import {
  Alert, Box, Button, Paper, TextField, Typography, useTheme,
} from '@mui/material';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { api } from '../api/client';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const theme = useTheme();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const submit = async () => {
    setError('');
    if (!form.full_name.trim()) return setError('Please enter your full name.');
    if (!EMAIL_PATTERN.test(form.email)) return setError('Please enter a valid email address.');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');

    setSubmitting(true);
    try {
      await api.ensureCsrf();
      await api.post('/auth/register', {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate('/login', { state: { registered: true } });
    } catch (err) {
      setError(err.message || 'Account registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box className="login-page" sx={{ background: theme.palette.background.default }}>
      <Paper className="login-card" elevation={8} sx={{ background: theme.palette.background.paper }}>
        <Box className="login-logo">
          <Typography variant="h5" fontWeight={800}>Create Student Account</Typography>
          <Typography variant="body2" color="text.secondary" mt={1}>
            Register to access the computer laboratory system.
          </Typography>
        </Box>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField
          label="Full Name"
          fullWidth
          value={form.full_name}
          onChange={update('full_name')}
          sx={{ mb: 2 }}
          disabled={submitting}
        />
        <TextField
          label="Email"
          type="email"
          fullWidth
          value={form.email}
          onChange={update('email')}
          sx={{ mb: 2 }}
          disabled={submitting}
        />
        <TextField
          label="Password"
          type="password"
          fullWidth
          value={form.password}
          onChange={update('password')}
          helperText="At least 8 characters"
          sx={{ mb: 2 }}
          disabled={submitting}
        />
        <TextField
          label="Confirm Password"
          type="password"
          fullWidth
          value={form.confirmPassword}
          onChange={update('confirmPassword')}
          sx={{ mb: 3 }}
          disabled={submitting}
          onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
        />
        <Button variant="contained" fullWidth size="large" onClick={submit} disabled={submitting} sx={{ mb: 1 }}>
          {submitting ? 'Creating Account…' : 'Create Account'}
        </Button>
        <Button component={RouterLink} to="/login" fullWidth size="small">
          Back to sign in
        </Button>
      </Paper>
    </Box>
  );
}
