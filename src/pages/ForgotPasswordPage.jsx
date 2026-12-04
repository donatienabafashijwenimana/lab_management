import React, { useState } from 'react';
import {
  Alert, Box, Button, Paper, TextField, Typography, useTheme,
} from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { api } from '../api/client';

export default function ForgotPasswordPage() {
  const theme = useTheme();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      await api.ensureCsrf();
      await api.post('/auth/forgot-password', { email: email.trim() });
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Password reset request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box className="login-page" sx={{ background: theme.palette.background.default }}>
      <Paper className="login-card" elevation={8} sx={{ background: theme.palette.background.paper }}>
        <Box className="login-logo">
          <Typography variant="h5" fontWeight={800}>Reset your password</Typography>
          <Typography variant="body2" color="text.secondary" mt={1}>
            Enter your account email and we will send a reset link if it matches an active account.
          </Typography>
        </Box>
        {submitted && (
          <Alert severity="success" sx={{ mb: 2 }}>
            If an active account matches that email, a password reset link will be sent.
          </Alert>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <TextField
          label="Email"
          type="email"
          fullWidth
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          sx={{ mb: 2 }}
          disabled={submitting}
          onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
        />
        <Button variant="contained" fullWidth size="large" onClick={submit} disabled={submitting} sx={{ mb: 1 }}>
          {submitting ? 'Sending…' : 'Send reset link'}
        </Button>
        <Button component={RouterLink} to="/login" fullWidth size="small">
          Back to sign in
        </Button>
      </Paper>
    </Box>
  );
}
