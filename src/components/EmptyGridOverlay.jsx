import React from 'react';
import { Box, Typography } from '@mui/material';
import { GridOverlay } from '@mui/x-data-grid';

export default function EmptyGridOverlay() {
  return (
    <GridOverlay>
      <Box className="empty-state">
        <Typography variant="body2" color="text.secondary">No records to display.</Typography>
      </Box>
    </GridOverlay>
  );
}
