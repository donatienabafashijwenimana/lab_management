import React from 'react';
import { Paper, Box, Typography, useTheme } from '@mui/material';

export default function StatCard({ label, value, icon, color, sub }) {
  const theme = useTheme();
  return (
    <Paper
      elevation={0}
      sx={{
        p: 2.5,
        minHeight: 116,
        height: '100%',
        borderRadius: 3,
        background: theme.palette.background.paper,
        border: `1px solid ${theme.palette.divider}`,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        position: 'relative',
        overflow: 'hidden',
        '&::before': {
          content: '""',
          position: 'absolute',
          top: 0, left: 0,
          width: '4px', height: '100%',
          background: color || theme.palette.primary.main,
          borderRadius: '3px 0 0 3px',
        },
      }}
    >
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography variant="body2" color="text.secondary" fontSize="0.75rem" fontWeight={600} sx={{ textTransform: 'uppercase', letterSpacing: '0.04em', lineHeight: 1.35 }}>
          {label}
        </Typography>
        {icon && <Box sx={{ color: color || theme.palette.primary.main, opacity: 0.85, display: 'flex', flexShrink: 0 }}>{icon}</Box>}
      </Box>
      <Typography fontFamily="'Inter', sans-serif" fontWeight={800} fontSize="1.8rem" lineHeight={1.15}>
        {value}
      </Typography>
      {sub && <Typography variant="caption" color="text.secondary" noWrap>{sub}</Typography>}
    </Paper>
  );
}
