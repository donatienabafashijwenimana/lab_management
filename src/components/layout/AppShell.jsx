import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Box, Drawer, useMediaQuery, useTheme } from '@mui/material';
import Sidebar from './Sidebar';
import Topbar from './Topbar';

export default function AppShell() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <Box
      className="app-shell"
      sx={{ background: theme.palette.background.default, color: theme.palette.text.primary }}
    >
      {isMobile ? (
        <Drawer
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          PaperProps={{
            sx: {
              width: 256,
              border: 0,
              background: theme.palette.mode === 'dark' ? '#0D1117' : '#1A2235',
            },
          }}
        >
          <Sidebar
            collapsed={false}
            onToggleCollapse={() => setMobileOpen(false)}
            onNavigate={() => setMobileOpen(false)}
          />
        </Drawer>
      ) : (
        <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((v) => !v)} />
      )}
      <Box className="main-content">
        <Topbar onOpenNav={() => setMobileOpen(true)} showNavToggle={isMobile} />
        <Box className="page-area">
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
