import React, { useState } from 'react';
import {
  Box, Paper, Typography, TextField, Button, Alert,
  useTheme, InputAdornment, IconButton,
} from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import { useStore } from '../store/useStore';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const theme = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const { login, toggleTheme, themeMode } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleLogin = async () => {
    if (!EMAIL_PATTERN.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setError('');
    setSubmitting(true);

    try {
      await login(email, password);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Sign in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box className="login-page" sx={{ background: theme.palette.background.default }}>
      <Paper className="login-card" elevation={8} sx={{ background: theme.palette.background.paper }}>
        <Box className="login-logo">
          <Box sx={{ fontSize: '2.5rem', mb: 0.5 }}>🖥️</Box>
          <Typography variant="h5" fontFamily="'Inter', sans-serif" fontWeight={800}>
            RP Karongi Lab
          </Typography>
          <Typography variant="body2" color="text.secondary" mt={0.5}>
            Computer Laboratory Management System
          </Typography>
        </Box>

        {location.state?.registered && (
          <Alert severity="success" sx={{ mb: 2 }}>Account created. Sign in with your new credentials.</Alert>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        <TextField
          label="Email" fullWidth value={email}
          onChange={(e) => setEmail(e.target.value)}
          type="email" sx={{ mb: 2 }}
          disabled={submitting}
          error={!!email && !EMAIL_PATTERN.test(email)}
          helperText={!!email && !EMAIL_PATTERN.test(email) ? 'Invalid email format' : ''}
          onKeyDown={(e) => { if (e.key === 'Enter') handleLogin(); }}
        />
        <TextField
          label="Password" fullWidth value={password}
          onChange={(e) => setPassword(e.target.value)}
          type={showPass ? 'text' : 'password'} sx={{ mb: 3 }}
          disabled={submitting}
          onKeyDown={(e) => { if (e.key === 'Enter') handleLogin(); }}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton onClick={() => setShowPass(!showPass)} edge="end">
                  {showPass ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />

        <Button component={RouterLink} to="/forgot-password" fullWidth size="small" sx={{ mb: 2, mt: -2 }}>
          Forgot password?
        </Button>

        <Button
          variant="contained" fullWidth size="large"
          onClick={handleLogin}
          disabled={submitting}
          startIcon={<LockOutlinedIcon />}
          sx={{ mb: 2, py: 1.4, fontFamily: "'Inter', sans-serif", fontSize: '1rem' }}
        >
          {submitting ? 'Signing In…' : 'Sign In'}
        </Button>

        <Button component={RouterLink} to="/register" fullWidth size="small" sx={{ mb: 1 }}>
          Create a student account
        </Button>

        <Button variant="text" size="small" fullWidth onClick={toggleTheme} sx={{ color: 'text.secondary' }}>
          Switch to {themeMode === 'dark' ? 'Light' : 'Dark'} Mode
        </Button>

        
      </Paper>
    </Box>
  );
}
