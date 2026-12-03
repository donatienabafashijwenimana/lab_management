import React from 'react';
import { Box } from '@mui/material';
import {
  GridToolbarColumnsButton,
  GridToolbarContainer,
  GridToolbarDensitySelector,
  GridToolbarExport,
  GridToolbarFilterButton,
  GridToolbarQuickFilter,
} from '@mui/x-data-grid';

export default function DataGridToolbar() {
  return (
    <GridToolbarContainer sx={{ gap: 0.5, flexWrap: 'wrap', px: 1.5, py: 1 }}>
      <GridToolbarQuickFilter debounceMs={250} placeholder="Search…" />
      <Box sx={{ flex: 1 }} />
      <GridToolbarColumnsButton />
      <GridToolbarFilterButton />
      <GridToolbarDensitySelector />
      <GridToolbarExport />
    </GridToolbarContainer>
  );
}
