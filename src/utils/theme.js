import { createTheme } from '@mui/material/styles';

export const buildTheme = (mode) =>
  createTheme({
    palette: {
      mode,
      success: { main: '#168A52' },
      warning: { main: '#B77900' },
      error: { main: '#D14343' },
      info: { main: '#2878B8' },
      ...(mode === 'dark'
        ? {
            primary: { main: '#00E5FF' },
            secondary: { main: '#FF4081' },
            background: { default: '#0A0D14', paper: '#111827' },
            surface: '#1A2235',
          }
        : {
            primary: { main: '#0057B7' },
            secondary: { main: '#E91E63' },
            background: { default: '#F0F4F8', paper: '#FFFFFF' },
            surface: '#E8EFF7',
          }),
    },
    typography: {
      fontFamily: '"Inter", sans-serif',
      h1: { fontFamily: '"Inter", sans-serif', fontWeight: 800 },
      h2: { fontFamily: '"Inter", sans-serif', fontWeight: 700 },
      h3: { fontFamily: '"Inter", sans-serif', fontWeight: 700 },
      h4: { fontFamily: '"Inter", sans-serif', fontWeight: 600 },
      h5: { fontFamily: '"Inter", sans-serif', fontWeight: 600 },
      h6: { fontFamily: '"Inter", sans-serif', fontWeight: 600 },
    },
    shape: { borderRadius: 12 },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 600,
            borderRadius: 8,
            '&:focus-visible': { outline: '2px solid currentColor', outlineOffset: 2 },
          },
        },
      },
      MuiTextField: {
        defaultProps: { size: 'small' },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            borderRadius: 14,
            maxHeight: 'calc(100dvh - 32px)',
          },
        },
      },
      MuiDialogTitle: {
        styleOverrides: {
          root: { fontWeight: 700, padding: '20px 24px' },
        },
      },
      MuiDialogContent: {
        styleOverrides: {
          root: { padding: 24 },
        },
      },
      MuiDialogActions: {
        styleOverrides: {
          root: { padding: '12px 24px 20px', gap: 8 },
        },
      },
      MuiChip: {
        styleOverrides: { root: { fontWeight: 600 } },
      },
      MuiDataGrid: {
        styleOverrides: {
          root: ({ theme }) => ({
            border: 'none',
            minWidth: 0,
            fontSize: '0.82rem',
            '& .MuiDataGrid-columnHeaders': {
              backgroundColor: theme.palette.action.hover,
              fontFamily: '"Inter", sans-serif',
              fontWeight: 700,
              fontSize: '0.72rem',
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            },
            '& .MuiDataGrid-columnHeader:focus, & .MuiDataGrid-cell:focus': { outline: 'none' },
            '& .MuiDataGrid-row:hover': { backgroundColor: theme.palette.action.hover },
            '& .MuiDataGrid-cell': { overflow: 'hidden', textOverflow: 'ellipsis' },
            '& .MuiDataGrid-toolbarContainer': {
              flexWrap: 'wrap',
              gap: 0.5,
              padding: '8px 12px',
            },
            '& .MuiDataGrid-footerContainer': { minHeight: 52 },
          }),
        },
      },
    },
  });
