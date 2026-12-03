import React, { useState } from 'react';
import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, Typography, Chip, IconButton, Tooltip, Grid, useTheme, Alert,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useStore } from '../store/useStore';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  computerId: '', type: 'Routine', technician: '', scheduledDate: '',
  completedDate: '', status: 'Scheduled', description: '', parts: '', cost: '',
};
const JOB_TYPES = ['Routine', 'Repair', 'Upgrade', 'Inspection'];
const JOB_STATUSES = ['Scheduled', 'In Progress', 'Completed', 'Cancelled'];

function validate(form) {
  const errs = {};
  if (!form.computerId) errs.computerId = 'Required';
  if (!form.technician.trim()) errs.technician = 'Required';
  if (!form.scheduledDate) errs.scheduledDate = 'Required';
  if (!form.description.trim()) errs.description = 'Required';
  if (form.cost !== '' && isNaN(Number(form.cost))) errs.cost = 'Must be a number';
  return errs;
}

export default function MaintenancePage() {
  const theme = useTheme();
  const { maintenanceJobs, computers, loading, error: dataError, addMaintenanceJob, updateMaintenanceJob, deleteMaintenanceJob, currentUser } = useStore();
  const canEdit = currentUser?.role === 'staff' || currentUser?.role === 'admin';

  const [dlgOpen, setDlgOpen] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [deleteId, setDeleteId] = useState(null);
  const [viewJob, setViewJob] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');

  const openAdd = () => { setForm(EMPTY_FORM); setErrors({}); setSaveErr(''); setEditId(null); setDlgOpen(true); };
  const openEdit = (row) => { setForm({ ...row }); setErrors({}); setSaveErr(''); setEditId(row.id); setDlgOpen(true); };

  const handleSave = async () => {
    const errs = validate(form);
    setErrors(errs);
    setSaveErr('');
    if (Object.keys(errs).length > 0) return;

    const payload = {
      computerId: form.computerId,
      type: form.type,
      technician: form.technician,
      scheduledDate: form.scheduledDate,
      completedDate: form.completedDate,
      status: form.status,
      description: form.description,
      parts: form.parts,
      cost: Number(form.cost) || 0,
    };

    setSaving(true);
    try {
      if (editId) await updateMaintenanceJob(editId, payload);
      else await addMaintenanceJob(payload);
      setDlgOpen(false);
    } catch (err) {
      setSaveErr(err.message);
      if (err.details && Object.keys(err.details).length > 0) setErrors(err.details);
    } finally {
      setSaving(false);
    }
  };

  const statusColor = (s) =>
    s === 'Completed' ? 'success' : s === 'In Progress' ? 'warning' : s === 'Scheduled' ? 'info' : 'default';

  const columns = [
    { field: 'computerName', headerName: 'Computer', flex: 1, minWidth: 130 },
    { field: 'type', headerName: 'Type', width: 110 },
    { field: 'technician', headerName: 'Technician', flex: 1, minWidth: 140 },
    { field: 'scheduledDate', headerName: 'Scheduled', width: 120 },
    {
      field: 'status', headerName: 'Status', width: 130,
      renderCell: ({ value }) => <Chip label={value} size="small" color={statusColor(value)} variant="outlined" />,
    },
    {
      field: 'actions', headerName: 'Actions', width: 130, sortable: false, filterable: false,
      renderCell: ({ row }) => (
        <Box>
          <Tooltip title="View maintenance details">
            <IconButton size="small" aria-label={`View maintenance job ${row.id}`} onClick={() => setViewJob(row)}>
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canEdit && (
            <>
              <Tooltip title="Edit"><IconButton size="small" aria-label={`Edit maintenance job ${row.id}`} onClick={() => openEdit(row)}><EditIcon fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Delete"><IconButton size="small" color="error" aria-label={`Delete maintenance job ${row.id}`} onClick={() => { setDeleteErr(''); setDeleteId(row.id); }}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box className="page-header">
        <Typography className="page-title">Maintenance Schedule</Typography>
        {canEdit && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>Add New Job</Button>
        )}
      </Box>

      {dataError && <Alert severity="error" sx={{ mb: 2 }}>{dataError}</Alert>}
      <Box className="data-grid-shell" sx={{ background: theme.palette.background.paper, borderColor: theme.palette.divider }}>
        <DataGrid
          rows={maintenanceJobs} columns={columns}
          loading={loading}
          slots={{ toolbar: DataGridToolbar, noRowsOverlay: EmptyGridOverlay }}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          disableRowSelectionOnClick sx={{ border: 'none' }}
        />
      </Box>

      <Dialog open={Boolean(viewJob)} onClose={() => setViewJob(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Maintenance Job Details</DialogTitle>
        <DialogContent dividers>
          {viewJob && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {[
                ['ID', viewJob.id],
                ['Computer', viewJob.computerName],
                ['Type', viewJob.type],
                ['Technician', viewJob.technician],
                ['Scheduled Date', viewJob.scheduledDate],
                ['Completed Date', viewJob.completedDate],
                ['Status', viewJob.status],
                ['Cost', `${Number(viewJob.cost || 0).toLocaleString()} RWF`],
                ['Parts Used', viewJob.parts],
                ['Description', viewJob.description],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2">{value || '—'}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewJob(null)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog open={dlgOpen} onClose={() => setDlgOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>
          {editId ? 'Edit Maintenance Job' : 'New Maintenance Job'}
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
            <Grid item xs={12} sm={6}>
              <TextField select label="Type" fullWidth value={form.type}
                onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                {JOB_TYPES.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField select label="Status" fullWidth value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
                {JOB_STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12}>
              <TextField label="Technician *" fullWidth value={form.technician}
                onChange={(e) => setForm((f) => ({ ...f, technician: e.target.value }))}
                error={!!errors.technician} helperText={errors.technician} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Scheduled Date *" type="date" fullWidth value={form.scheduledDate}
                onChange={(e) => setForm((f) => ({ ...f, scheduledDate: e.target.value }))}
                InputLabelProps={{ shrink: true }} error={!!errors.scheduledDate} helperText={errors.scheduledDate} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Completed Date" type="date" fullWidth value={form.completedDate}
                onChange={(e) => setForm((f) => ({ ...f, completedDate: e.target.value }))}
                InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12}>
              <TextField label="Description *" fullWidth multiline rows={2} value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                error={!!errors.description} helperText={errors.description} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Parts Used" fullWidth value={form.parts}
                onChange={(e) => setForm((f) => ({ ...f, parts: e.target.value }))} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Cost (RWF)" fullWidth value={form.cost} type="number"
                onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
                error={!!errors.cost} helperText={errors.cost} />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDlgOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : editId ? 'Save' : 'Add'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)}>
        <DialogTitle>Delete Job?</DialogTitle>
        <DialogContent>
          {deleteErr && <Alert severity="error" sx={{ mb: 2 }}>{deleteErr}</Alert>}
          <Typography>This will remove the maintenance record permanently.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteId(null)} disabled={deleting}>Cancel</Button>
          <Button
            color="error" variant="contained" disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              setDeleteErr('');
              try {
                await deleteMaintenanceJob(deleteId);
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
