import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Box, Tooltip, IconButton, Divider, Typography, Switch,
} from '@mui/material';
import DashboardIcon from '@mui/icons-material/Dashboard';
import ComputerIcon from '@mui/icons-material/Computer';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import EventNoteIcon from '@mui/icons-material/EventNote';
import BuildIcon from '@mui/icons-material/Build';
import HistoryIcon from '@mui/icons-material/History';
import BarChartIcon from '@mui/icons-material/BarChart';
import MenuOpenIcon from '@mui/icons-material/MenuOpen';
import MenuIcon from '@mui/icons-material/Menu';
import LogoutIcon from '@mui/icons-material/Logout';
import LightModeIcon from '@mui/icons-material/LightMode';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import SchoolIcon from '@mui/icons-material/School';
import AppsIcon from '@mui/icons-material/Apps';
import ReportProblemIcon from '@mui/icons-material/ReportProblem';
import PeopleIcon from '@mui/icons-material/People';
import { useStore } from '../../store/useStore';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', icon: <DashboardIcon fontSize="small" />, to: '/dashboard', roles: ['admin', 'staff', 'student'] },
    ],
  },
  {
    label: 'Resources',
    items: [
      { label: 'Computers', icon: <ComputerIcon fontSize="small" />, to: '/computers', roles: ['admin', 'staff', 'student'] },
      { label: 'Laboratories', icon: <SchoolIcon fontSize="small" />, to: '/laboratories', roles: ['admin', 'staff'] },
      { label: 'Software', icon: <AppsIcon fontSize="small" />, to: '/software', roles: ['admin'] },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Computer Reservations', icon: <EventAvailableIcon fontSize="small" />, to: '/reservations', roles: ['admin', 'staff', 'student'] },
      { label: 'Lab Reservations', icon: <EventNoteIcon fontSize="small" />, to: '/lab-reservations', roles: ['admin', 'staff'] },
      { label: 'Usage Logs', icon: <HistoryIcon fontSize="small" />, to: '/logs', roles: ['admin'] },
      { label: 'Maintenance', icon: <BuildIcon fontSize="small" />, to: '/maintenance', roles: ['admin'] },
      { label: 'Malfunction Reports', icon: <ReportProblemIcon fontSize="small" />, to: '/incidents', roles: ['admin', 'student'] },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Analytics', icon: <BarChartIcon fontSize="small" />, to: '/analytics', roles: ['admin', 'student'] },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Users', icon: <PeopleIcon fontSize="small" />, to: '/users', roles: ['admin'] },
    ],
  },
];

export default function Sidebar({ collapsed, onToggleCollapse, onNavigate }) {
  const navigate = useNavigate();
  const { themeMode, toggleTheme, logout, currentUser } = useStore();
  const isDark = themeMode === 'dark';

  const bg = isDark ? '#0D1117' : '#1A2235';
  const fg = '#FFFFFF';
  const activeBg = isDark
    ? 'rgba(0,229,255,0.12)'
    : 'rgba(255,255,255,0.18)';
  const activeColor = isDark ? '#00E5FF' : '#FFFFFF';
  const mutedFg = 'rgba(255,255,255,0.55)';

  const handleLogout = async () => {
    await logout();
    onNavigate?.();
    navigate('/login');
  };

  return (
    <Box
      className={`sidebar ${collapsed ? 'collapsed' : ''}`}
      sx={{
        background: bg,
        color: fg,
        borderRight: 'none',
        '--sidebar-active-bg': activeBg,
        '--sidebar-active-color': activeColor,
        '--sidebar-muted-color': mutedFg,
      }}
    >
      <Box className="sidebar-brand">
        {!collapsed && (
          <Box className="sidebar-brand-copy">
            <Typography fontFamily="'Inter', sans-serif" fontWeight={800} fontSize="0.95rem" noWrap>
              LabManager
            </Typography>
            <Typography fontSize="0.65rem" noWrap sx={{ color: mutedFg }}>RP Karongi College</Typography>
          </Box>
        )}
        <Tooltip title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} placement="right">
          <IconButton
            size="small"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={onToggleCollapse}
            sx={{ color: fg, flexShrink: 0 }}
          >
            {collapsed ? <MenuIcon fontSize="small" /> : <MenuOpenIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Box>

      {!collapsed && currentUser && (
        <Box className="sidebar-profile">
          <Box className="sidebar-profile-card">
            <Typography fontSize="0.75rem" fontWeight={700} noWrap title={currentUser.name}>{currentUser.name}</Typography>
            <Typography fontSize="0.65rem" sx={{ color: mutedFg, textTransform: 'capitalize' }}>{currentUser.role}</Typography>
          </Box>
        </Box>
      )}

      <Divider className="sidebar-divider" />

      <Box component="nav" className="sidebar-nav" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => currentUser && item.roles.includes(currentUser.role)
          );
          if (visibleItems.length === 0) return null;

          return (
            <Box key={group.label} className="sidebar-nav-group">
              {!collapsed && (
                <Typography
                  component="div"
                  className="sidebar-group-label"
                >
                  {group.label}
                </Typography>
              )}
              {visibleItems.map((item) => (
                <Tooltip key={item.to} title={collapsed ? item.label : ''} placement="right">
                  <NavLink
                    to={item.to}
                    className="nav-item"
                    onClick={onNavigate}
                    style={({ isActive }) => ({
                      fontFamily: "'Inter', sans-serif",
                      fontSize: '0.875rem',
                      fontWeight: isActive ? 700 : 400,
                      textDecoration: 'none',
                      justifyContent: collapsed ? 'center' : 'flex-start',
                    })}
                  >
                    {item.icon}
                    {!collapsed && item.label}
                  </NavLink>
                </Tooltip>
              ))}
            </Box>
          );
        })}
      </Box>

      <Divider className="sidebar-divider" />

      <Box className="sidebar-footer">
        <Box className={`sidebar-theme ${collapsed ? 'collapsed' : ''}`}>
          {!collapsed && (
            <>
              <Box className="sidebar-theme-label">
                {isDark ? <DarkModeIcon /> : <LightModeIcon />}
                <Typography fontSize="0.78rem" noWrap>
                  {isDark ? 'Dark Mode' : 'Light Mode'}
                </Typography>
              </Box>
              <Tooltip title="Toggle theme">
                <Switch
                  checked={isDark}
                  onChange={toggleTheme}
                  size="small"
                  inputProps={{ 'aria-label': 'Toggle dark mode' }}
                  sx={{
                    '& .MuiSwitch-thumb': { background: isDark ? '#00E5FF' : '#FFFFFF' },
                    '& .MuiSwitch-track': { background: 'rgba(255,255,255,0.2) !important' },
                  }}
                />
              </Tooltip>
            </>
          )}
          {collapsed && (
            <Tooltip title="Toggle theme" placement="right">
              <IconButton aria-label="Toggle dark mode" onClick={toggleTheme} size="small" sx={{ color: mutedFg }}>
                {isDark ? <DarkModeIcon fontSize="small" /> : <LightModeIcon fontSize="small" />}
              </IconButton>
            </Tooltip>
          )}
        </Box>

        {collapsed ? (
          <Tooltip title="Logout" placement="right">
            <IconButton aria-label="Logout" onClick={handleLogout} sx={{ color: mutedFg, alignSelf: 'center', mb: 1 }}>
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        ) : (
          <Box
            component="button"
            type="button"
            className="nav-item sidebar-logout"
            onClick={handleLogout}
          >
            <LogoutIcon fontSize="small" />
            Logout
          </Box>
        )}
      </Box>
    </Box>
  );
}
