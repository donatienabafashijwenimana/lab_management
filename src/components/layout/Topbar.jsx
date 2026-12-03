import React from 'react';
import {
  Avatar, Box, Typography, IconButton, Tooltip, useTheme,
} from '@mui/material';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import MenuIcon from '@mui/icons-material/Menu';
import { useStore } from '../../store/useStore';

export default function Topbar({ onOpenNav, showNavToggle = false }) {
  const theme = useTheme();
  const { themeMode, toggleTheme, currentUser } = useStore();
  const isDark = themeMode === 'dark';

  return (
    <Box
      className="topbar"
      sx={{
        background: theme.palette.background.paper,
        borderBottomColor: theme.palette.divider,
      }}
    >
      <Box display="flex" alignItems="center" gap={{ xs: 1, sm: 1.5 }} minWidth={0}>
        {showNavToggle && (
          <IconButton aria-label="Open navigation" onClick={onOpenNav} size="small">
            <MenuIcon />
          </IconButton>
        )}
        <Typography variant="body2" color="text.secondary" fontSize="0.8rem" noWrap sx={{ display: { xs: 'none', sm: 'block' } }}>
          {new Date().toLocaleDateString('en-RW', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
        </Typography>
      </Box>

      <Box display="flex" alignItems="center" gap={{ xs: 0.5, sm: 1 }} minWidth={0}>
        <Tooltip title={`Switch to ${isDark ? 'Light' : 'Dark'} mode`}>
          <IconButton aria-label="Toggle color theme" onClick={toggleTheme} size="small">
            {isDark ? <LightModeIcon fontSize="small" /> : <DarkModeIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
        {currentUser && (
          <Box className="topbar-profile">
            <Avatar sx={{ width: 32, height: 32, fontSize: '0.8rem', bgcolor: 'primary.main' }}>
              {currentUser.name?.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()}
            </Avatar>
            <Box minWidth={0} sx={{ display: { xs: 'none', sm: 'block' } }}>
              <Typography variant="body2" fontWeight={700} noWrap>{currentUser.name}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'capitalize' }}>{currentUser.role}</Typography>
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
}
