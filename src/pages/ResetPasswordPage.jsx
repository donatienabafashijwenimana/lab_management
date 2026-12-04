import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Paper, TextField, Typography, useTheme,
} from '@mui/material';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';

export default function ResetPasswordPage() {
  const theme = useTheme();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token] = useState(() => searchParams.get('token') || '');
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (token) navigate('/reset-password', { replace: true });
  }, [navigate, token]);

  const submit = async () => {
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== passwordConfirmation) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      await api.ensureCsrf();
      const response = await api.post('/auth/reset-password', {
        token,
        password,
        passwordConfirmation,
      });
      setSuccess(response.message || 'Password reset successfully. You can now sign in.');
    } catch (err) {
      setError(err.message || 'Password reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box className="login-page" sx={{ background: theme.palette.background.default }}>
      <Paper className="login-card" elevation={8} sx={{ background: theme.palette.background.paper }}>
        <Box className="login-logo">
          <Typography variant="h5" fontWeight={800}>Choose a new password</Typography>
          <Typography variant="body2" color="text.secondary" mt={1}>
            Reset links expire after one hour and can only be used once.
          </Typography>
        </Box>
        {!token && <Alert severity="error" sx={{ mb: 2 }}>The password reset link is invalid or incomplete.</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {success && <Alert severity="success" sx={{ mb: 2 }}>{success}</Alert>}
        {!success && (
          <>
            <TextField
              label="New password"
              type="password"
              fullWidth
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              helperText="At least 8 characters"
              sx={{ mb: 2 }}
              disabled={submitting || !token}
            />
            <TextField
              label="Confirm new password"
              type="password"
              fullWidth
              value={passwordConfirmation}
              onChange={(event) => setPasswordConfirmation(event.target.value)}
              sx={{ mb: 2 }}
              disabled={submitting || !token}
              onKeyDown={(event) => { if (event.key === 'Enter') submit(); }}
            />
            <Button
              variant="contained"
              fullWidth
              size="large"
              onClick={submit}
              disabled={submitting || !token}
              sx={{ mb: 1 }}
            >
              {submitting ? 'Resetting…' : 'Reset password'}
            </Button>
          </>
        )}
        <Button component={RouterLink} to="/login" fullWidth size="small">
          Back to sign in
        </Button>
      </Paper>
    </Box>
  );
}
