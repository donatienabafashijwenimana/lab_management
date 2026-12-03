import React, { useState } from 'react';
import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, Typography, IconButton, Tooltip, Grid, useTheme, Alert,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useStore } from '../store/useStore';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  computerId: '', user: '', date: '', startTime: '', endTime: '', purpose: '',
};

function validate(form) {
  const errs = {};
  if (!form.computerId) errs.computerId = 'Required';
  if (!form.user.trim()) errs.user = 'Required';
  if (!form.date) errs.date = 'Required';
  if (!form.startTime) errs.startTime = 'Required';
  if (!form.endTime) errs.endTime = 'Required';
  else if (form.startTime && form.endTime && form.endTime <= form.startTime)
    errs.endTime = 'End time must be after start';
  if (!form.purpose.trim()) errs.purpose = 'Required';
  return errs;
}

function calcDuration(start, end) {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  return Math.max(0, (eh * 60 + em) - (sh * 60 + sm));
}

export default function UsageLogsPage() {
  const theme = useTheme();
  const { usageLogs, computers, loading, error: dataError, addUsageLog, deleteUsageLog, currentUser } = useStore();
  const canEdit = currentUser?.role === 'staff' || currentUser?.role === 'admin';

  const [dlgOpen, setDlgOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [deleteId, setDeleteId] = useState(null);
  const [viewLog, setViewLog] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  const openAdd = () => { setForm(EMPTY_FORM); setErrors({}); setSaveErr(''); setDlgOpen(true); };

  const handleSave = async () => {
    const errs = validate(form);
    setErrors(errs);
    setSaveErr('');
    if (Object.keys(errs).length > 0) return;

    // duration is ignored by the API: MySQL derives it from the time range.
    const payload = {
      computerId: form.computerId,
      user: form.user,
      date: form.date,
      startTime: form.startTime,
      endTime: form.endTime,
      purpose: form.purpose,
    };

    setSaving(true);
    try {
      await addUsageLog(payload);
      setDlgOpen(false);
    } catch (err) {
      setSaveErr(err.message);
      if (err.details && Object.keys(err.details).length > 0) setErrors(err.details);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { field: 'computerName', headerName: 'Computer', flex: 1, minWidth: 130 },
    { field: 'user', headerName: 'User', flex: 1, minWidth: 140 },
    { field: 'date', headerName: 'Date', width: 120 },
    {
      field: 'timeSlot', headerName: 'Time Slot', width: 130,
      renderCell: ({ row }) => `${row.startTime} – ${row.endTime}`,
    },
    {
      field: 'actions', headerName: 'Actions', width: canEdit ? 90 : 50, sortable: false, filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center">
          <Tooltip title="View log details">
            <IconButton size="small" aria-label={`View usage log ${row.id}`} onClick={() => setViewLog(row)}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canEdit && (
            <Tooltip title="Delete">
              <IconButton size="small" color="error" aria-label={`Delete usage log ${row.id}`} onClick={() => { setDeleteErr(''); setDeleteId(row.id); }}>
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box className="page-header">
        <Typography className="page-title">Usage Logs</Typography>
        {canEdit && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>
            Add New Log
          </Button>
        )}
      </Box>

      {dataError && <Alert severity="error" sx={{ mb: 2 }}>{dataError}</Alert>}
      <Box className="data-grid-shell" sx={{ background: theme.palette.background.paper, borderColor: theme.palette.divider }}>
        <DataGrid
          rows={usageLogs} columns={columns}
          loading={loading}
          slots={{ toolbar: DataGridToolbar, noRowsOverlay: EmptyGridOverlay }}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          disableRowSelectionOnClick sx={{ border: 'none' }}
        />
      </Box>

      <Dialog open={Boolean(viewLog)} onClose={() => setViewLog(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Usage Log Details</DialogTitle>
        <DialogContent dividers>
          {viewLog && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {[
                ['ID', viewLog.id],
                ['Computer', viewLog.computerName],
                ['User', viewLog.user],
                ['Date', viewLog.date],
                ['Start Time', viewLog.startTime],
                ['End Time', viewLog.endTime],
                ['Duration', `${viewLog.duration} min`],
                ['Purpose', viewLog.purpose],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2">{value || '—'}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewLog(null)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog open={dlgOpen} onClose={() => setDlgOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>
          Log Usage Session
        </DialogTitle>
        <DialogContent dividers>
          {saveErr && <Alert severity="error" sx={{ mb: 2 }}>{saveErr}</Alert>}
          <Grid container spacing={2} mt={0}>
            <Grid item xs={12}>
              <TextField select label="Computer *" fullWidth value={form.computerId}
                onChange={(e) => setForm((f) => ({ ...f, computerId: e.target.value }))}
                error={!!errors.computerId} helperText={errors.computerId}>
                {computers.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField label="User Name *" fullWidth value={form.user}
                onChange={(e) => setForm((f) => ({ ...f, user: e.target.value }))}
                error={!!errors.user} helperText={errors.user} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField label="Date *" type="date" fullWidth value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                InputLabelProps={{ shrink: true }} error={!!errors.date} helperText={errors.date} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField label="Start Time *" type="time" fullWidth value={form.startTime}
                onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
                InputLabelProps={{ shrink: true }} error={!!errors.startTime} helperText={errors.startTime} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField label="End Time *" type="time" fullWidth value={form.endTime}
                onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
                InputLabelProps={{ shrink: true }} error={!!errors.endTime} helperText={errors.endTime} />
            </Grid>
            <Grid item xs={12}>
              <TextField label="Purpose *" fullWidth value={form.purpose}
                onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}
                error={!!errors.purpose} helperText={errors.purpose} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDlgOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save Log'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)}>
        <DialogTitle>Delete Log Entry?</DialogTitle>
        <DialogContent>
          {deleteErr && <Alert severity="error" sx={{ mb: 2 }}>{deleteErr}</Alert>}
          <Typography>This action cannot be undone.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteId(null)} disabled={deleting}>Cancel</Button>
          <Button
            color="error" variant="contained" disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              setDeleteErr('');
              try {
                await deleteUsageLog(deleteId);
                setDeleteId(null);
              } catch (err) {
                setDeleteErr(err.message);
              } finally {
                setDeleting(false);
              }
            }}
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
