import React, { useState, useEffect } from 'react';
import {
  Box, Button, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, MenuItem, Typography, Chip, IconButton, Tooltip, Grid, Alert, useTheme,
} from '@mui/material';
import { DataGrid } from '@mui/x-data-grid';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { useStore } from '../store/useStore';
import { api } from '../api/client';
import { getKigaliDateTime } from '../utils/dateTime';
import DataGridToolbar from '../components/DataGridToolbar';
import EmptyGridOverlay from '../components/EmptyGridOverlay';

const EMPTY_FORM = {
  computerId: '', studentName: '', studentEmail: '', reservedForRole: '', reservedForUserId: '',
  date: '', startTime: '', endTime: '', purpose: '', status: 'Pending',
};

const STATUSES = ['Pending', 'Confirmed', 'Cancelled'];

function validate(form) {
  const errs = {};
  if (!form.computerId) errs.computerId = 'Required';
  if (!form.studentName.trim()) errs.studentName = 'Required';
  if (!form.studentEmail.trim()) errs.studentEmail = 'Required';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.studentEmail)) errs.studentEmail = 'Invalid email format';
  if (!form.date) errs.date = 'Required';
  if (!form.startTime) errs.startTime = 'Required';
  if (!form.endTime) errs.endTime = 'Required';
  else if (form.startTime && form.endTime && form.endTime <= form.startTime) errs.endTime = 'End time must be after start time';
  if (!form.purpose.trim()) errs.purpose = 'Required';
  return errs;
}

export default function ReservationsPage() {
  const theme = useTheme();
  const { date: today, time: currentTime } = getKigaliDateTime();
  const { reservations, computers, loading, error: dataError, addReservation, updateReservation, deleteReservation, hasConflict, currentUser } = useStore();
  const canManage = currentUser?.role === 'admin';
  const isStaff = currentUser?.role === 'staff';
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [conflictErr, setConflictErr] = useState('');
  const [deleteId, setDeleteId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState('');
  const [statusChange, setStatusChange] = useState(null);
  const [viewReservation, setViewReservation] = useState(null);
  const [statusChangeError, setStatusChangeError] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [reservationUsers, setReservationUsers] = useState([]);
  const [reservationUsersError, setReservationUsersError] = useState('');
  const [reservationUsersLoading, setReservationUsersLoading] = useState(false);

  const availableComputers = computers.filter((computer) => computer.status === 'Available');
  const eligibleUsers = reservationUsers.filter(
    (user) => user.role === form.reservedForRole && Number(user.is_active) === 1
  );

  useEffect(() => {
    if (!canManage) return undefined;

    let active = true;
    setReservationUsersLoading(true);
    api.get('/users')
      .then((data) => {
        if (active) setReservationUsers(data.items);
      })
      .catch((err) => {
        if (active) setReservationUsersError(err.message);
      })
      .finally(() => {
        if (active) setReservationUsersLoading(false);
      });

    return () => { active = false; };
  }, [canManage]);

  const openAdd = () => {
    setForm({
      ...EMPTY_FORM,
      studentName: canManage ? '' : currentUser?.name || '',
      studentEmail: canManage ? '' : currentUser?.email || '',
      reservedForRole: canManage ? 'student' : currentUser?.role || '',
    });
    setErrors({}); setConflictErr(''); setEditId(null); setDlgOpen(true);
  };
  const openEdit = (row) => {
    setForm({ ...row }); setErrors({}); setConflictErr(''); setEditId(row.id); setDlgOpen(true);
  };

  const confirmStatusChange = async () => {
    if (!statusChange) return;
    setStatusSaving(true);
    setStatusChangeError('');
    try {
      await updateReservation(statusChange.row.id, {
        ...statusChange.row,
        status: statusChange.status,
      });
      setStatusChange(null);
    } catch (err) {
      setStatusChangeError(err.message);
    } finally {
      setStatusSaving(false);
    }
  };

  // The handleSave function remains the same as it handles the form submission
  // regardless of how the dialog was opened.
  const handleSave = async () => {
    const errs = validate(form);
    if (canManage && !editId && !form.reservedForUserId) {
      errs.reservedForUserId = 'Select a user';
    }
    setErrors(errs);
    setConflictErr('');
    if (Object.keys(errs).length > 0) return;

    const conflict = hasConflict(form.computerId, form.date, form.startTime, form.endTime, editId);
    if (conflict) {
      setConflictErr(`⚠️ Time conflict! Another reservation already exists for this computer on ${form.date} during the selected time slot.`);
      return;
    }

    setSaving(true);
    try {
      if (editId) {
        await updateReservation(editId, form);
      } else {
        await addReservation(form);
      }
      setDlgOpen(false);
    } catch (err) {
      setConflictErr(err.message);
      if (err.details && Object.keys(err.details).length > 0) setErrors(err.details);
    } finally {
      setSaving(false);
    }
  };
  const [dlgOpen, setDlgOpen] = useState(false); // Moved this declaration here to be consistent.

  const columns = [
    { field: 'computerName', headerName: 'Computer', flex: 1, minWidth: 130 },
    { field: 'studentName', headerName: 'Name', flex: 1, minWidth: 140 },
    { field: 'date', headerName: 'Date', width: 120 },
    {
      field: 'time', headerName: 'Time Slot', width: 130,
      renderCell: ({ row }) => `${row.startTime} – ${row.endTime}`,
    },
    {
      field: 'status', headerName: 'Status', width: 120,
      renderCell: ({ value }) => (
        <Chip label={value} size="small"
          color={value === 'Confirmed' ? 'success' : value === 'Pending' ? 'warning' : 'default'}
          variant="outlined" />
      ),
    },
    {
      field: 'actions', headerName: 'Actions', width: 145, sortable: false, filterable: false,
      renderCell: ({ row }) => (
        <Box display="flex" alignItems="center">
          <Tooltip title="View reservation details">
            <IconButton
              size="small"
              aria-label={`View reservation ${row.id}`}
              onClick={(event) => {
                event.stopPropagation();
                setViewReservation(row);
              }}
            >
              <VisibilityIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {canManage && row.status === 'Pending' && (
            <>
              <Tooltip title="Approve reservation">
                <IconButton
                  size="small"
                  color="success"
                  aria-label={`Approve reservation ${row.id}`}
                  onClick={() => { setStatusChange({ row, status: 'Confirmed' }); setStatusChangeError(''); }}
                >
                  <CheckCircleOutlineIcon fontSize="small" />
                </IconButton>
              </Tooltip>
              <Tooltip title="Reject reservation">
                <IconButton
                  size="small"
                  color="error"
                  aria-label={`Reject reservation ${row.id}`}
                  onClick={() => { setStatusChange({ row, status: 'Cancelled' }); setStatusChangeError(''); }}
                >
                  <CancelOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
          {isStaff && row.status !== 'Cancelled' && (
            <Tooltip title="Cancel your reservation">
              <IconButton
                size="small"
                color="error"
                aria-label={`Cancel reservation ${row.id}`}
                onClick={() => {
                  setStatusChange({ row, status: 'Cancelled' });
                  setStatusChangeError('');
                }}
              >
                <CancelOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
          {currentUser?.role === 'student' && row.studentEmail === currentUser.email && row.status === 'Pending' && (
            <>
              <Tooltip title="Edit"><IconButton size="small" onClick={() => openEdit(row)}><EditIcon fontSize="small" /></IconButton></Tooltip>
              <Tooltip title="Cancel reservation">
                <IconButton
                  size="small"
                  color="error"
                  aria-label={`Cancel reservation ${row.id}`}
                  onClick={() => { setStatusChange({ row, status: 'Cancelled' }); setStatusChangeError(''); }}
                >
                  <CancelOutlinedIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </>
          )}
        </Box>
      ),
    },
  ];

  return (
    <Box>
      <Box className="page-header">
        <Typography className="page-title">Computer Reservations</Typography>
        {(canManage || isStaff || currentUser?.role === 'student') && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openAdd}>
            Add Computer Reservation
          </Button>
        )}
      </Box>

      {dataError && <Alert severity="error" sx={{ mb: 2 }}>{dataError}</Alert>}
      {canManage && reservationUsersError && (
        <Alert severity="error" sx={{ mb: 2 }}>{reservationUsersError}</Alert>
      )}
      <Box className="data-grid-shell" sx={{ background: theme.palette.background.paper, borderColor: theme.palette.divider }}>
        <DataGrid
          rows={reservations} columns={columns}
          loading={loading}
          slots={{ toolbar: DataGridToolbar, noRowsOverlay: EmptyGridOverlay }}
          pageSizeOptions={[10, 25, 50]}
          initialState={{ pagination: { paginationModel: { pageSize: 10 } } }}
          disableRowSelectionOnClick sx={{ border: 'none' }}
          onRowClick={(params) => {
            const isOwner = currentUser && params.row.studentEmail === currentUser.email;
            const isPending = params.row.status === 'Pending';
            // Allow students to edit their own data by clicking the row ONLY if pending
            if (currentUser?.role === 'student' && isOwner && isPending) { // Only students can edit their own pending reservations via row click
              openEdit(params.row);
            }
          }}
        />
      </Box>

      <Dialog open={Boolean(viewReservation)} onClose={() => setViewReservation(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Computer Reservation Details</DialogTitle>
        <DialogContent dividers>
          {viewReservation && (
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 2 }}>
              {[
                ['ID', viewReservation.id],
                ['Computer', viewReservation.computerName],
                ['Name', viewReservation.studentName],
                ['Email', viewReservation.studentEmail],
                ['Date', viewReservation.date],
                ['Time', `${viewReservation.startTime} – ${viewReservation.endTime}`],
                ['Purpose', viewReservation.purpose],
                ['Status', viewReservation.status],
              ].map(([label, value]) => (
                <Box key={label}>
                  <Typography variant="caption" color="text.secondary">{label}</Typography>
                  <Typography variant="body2">{value || '—'}</Typography>
                </Box>
              ))}
            </Box>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setViewReservation(null)}>Close</Button></DialogActions>
      </Dialog>

      {/* ── Add/Edit Dialog ───────────────────────────────────────────── */}
      <Dialog open={dlgOpen} onClose={() => setDlgOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Inter', sans-serif", fontWeight: 700 }}>
          {editId ? 'Edit Reservation' : 'New Reservation'}
        </DialogTitle>
        <DialogContent dividers>
          {conflictErr && <Alert severity="error" sx={{ mb: 2 }}>{conflictErr}</Alert>}
          <Grid container spacing={2} mt={0}>
            {canManage && !editId && (
              <>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="Reservation For *"
                    fullWidth
                    value={form.reservedForRole}
                    onChange={(event) => {
                      setForm((current) => ({
                        ...current,
                        reservedForRole: event.target.value,
                        reservedForUserId: '',
                        studentName: '',
                        studentEmail: '',
                      }));
                      setErrors((current) => ({ ...current, reservedForUserId: undefined }));
                    }}
                  >
                    <MenuItem value="student">Student</MenuItem>
                    <MenuItem value="staff">Staff</MenuItem>
                  </TextField>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    select
                    label="User *"
                    fullWidth
                    value={form.reservedForUserId}
                    disabled={reservationUsersLoading || eligibleUsers.length === 0}
                    onChange={(event) => {
                      const user = eligibleUsers.find(
                        (candidate) => String(candidate.id) === event.target.value
                      );
                      setForm((current) => ({
                        ...current,
                        reservedForUserId: event.target.value,
                        studentName: user?.full_name || '',
                        studentEmail: user?.email || '',
                      }));
                    }}
                    error={!!errors.reservedForUserId}
                    helperText={
                      errors.reservedForUserId
                      || (reservationUsersLoading
                        ? 'Loading users…'
                        : eligibleUsers.length === 0
                          ? 'No active users with this role'
                          : 'Select an active user')
                    }
                  >
                    {eligibleUsers.map((user) => (
                      <MenuItem key={user.id} value={String(user.id)}>
                        {user.full_name} ({user.email})
                      </MenuItem>
                    ))}
                  </TextField>
                </Grid>
              </>
            )}
            <Grid item xs={12}>
              <TextField
                select label="Computer *" fullWidth value={form.computerId}
                onChange={(e) => { setForm((f) => ({ ...f, computerId: e.target.value })); setConflictErr(''); }}
                error={!!errors.computerId} helperText={errors.computerId || 'Only available computers shown'}
              >
                {availableComputers.map((c) => (
                  <MenuItem key={c.id} value={c.id}>{c.name} ({c.status})</MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Name *" fullWidth value={form.studentName}
                InputProps={{ readOnly: true }}
                error={!!errors.studentName}
                helperText={errors.studentName || (canManage ? 'From the selected user account' : 'From your signed-in account')} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField label="Email *" fullWidth value={form.studentEmail}
                InputProps={{ readOnly: true }}
                error={!!errors.studentEmail}
                helperText={errors.studentEmail || (canManage ? 'From the selected user account' : 'From your signed-in account')}
                type="email" />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField label="Date *" type="date" fullWidth value={form.date}
                onChange={(e) => { setForm((f) => ({ ...f, date: e.target.value })); setConflictErr(''); }}
                InputLabelProps={{ shrink: true }}
                inputProps={{ min: today }}
                error={!!errors.date} helperText={errors.date} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField label="Start Time *" type="time" fullWidth value={form.startTime}
                onChange={(e) => { setForm((f) => ({ ...f, startTime: e.target.value })); setConflictErr(''); }}
                InputLabelProps={{ shrink: true }}
                inputProps={{ min: form.date === today ? currentTime : undefined }}
                error={!!errors.startTime} helperText={errors.startTime} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField label="End Time *" type="time" fullWidth value={form.endTime}
                onChange={(e) => { setForm((f) => ({ ...f, endTime: e.target.value })); setConflictErr(''); }}
                InputLabelProps={{ shrink: true }}
                inputProps={{ min: form.date === today ? (form.startTime > currentTime ? form.startTime : currentTime) : form.startTime || undefined }}
                error={!!errors.endTime} helperText={errors.endTime} />
            </Grid>
            <Grid item xs={12}>
              <TextField label="Purpose *" fullWidth value={form.purpose}
                onChange={(e) => setForm((f) => ({ ...f, purpose: e.target.value }))}
                error={!!errors.purpose} helperText={errors.purpose} />
            </Grid>
            <Grid item xs={12}>
              <TextField select label="Status" fullWidth value={form.status}
                disabled={!canManage}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                {STATUSES.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
              </TextField>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDlgOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : editId ? 'Save' : 'Book'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(statusChange)}
        onClose={() => !statusSaving && setStatusChange(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>
          {statusChange?.status === 'Confirmed'
            ? 'Approve Reservation?'
            : isStaff ? 'Cancel Your Reservation?' : 'Reject Reservation?'}
        </DialogTitle>
        <DialogContent dividers>
          {statusChangeError && <Alert severity="error" sx={{ mb: 2 }}>{statusChangeError}</Alert>}
          <Typography>
            {statusChange?.status === 'Confirmed'
              ? `Confirm the reservation for ${statusChange?.row.studentName}?`
              : isStaff
                ? `Cancel your reservation for ${statusChange?.row.computerName}?`
                : `Reject the reservation for ${statusChange?.row.studentName}? It will be marked cancelled.`}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStatusChange(null)} disabled={statusSaving}>Back</Button>
          <Button
            variant="contained"
            color={statusChange?.status === 'Confirmed' ? 'success' : 'error'}
            onClick={confirmStatusChange}
            disabled={statusSaving}
          >
            {statusSaving
              ? 'Saving…'
              : statusChange?.status === 'Confirmed'
                ? 'Approve'
                : isStaff ? 'Cancel Reservation' : 'Reject'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ── Delete Confirm ─────────────────────────────────────────────── */}
      <Dialog open={!!deleteId} onClose={() => setDeleteId(null)}>
        <DialogTitle>Cancel Reservation?</DialogTitle>
        <DialogContent>
          {deleteErr && <Alert severity="error" sx={{ mb: 2 }}>{deleteErr}</Alert>}
          <Typography>This will permanently remove the reservation.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteId(null)} disabled={deleting}>Back</Button>
          <Button
            color="error" variant="contained" disabled={deleting}
            onClick={async () => {
              setDeleting(true);
              setDeleteErr('');
              try {
                await deleteReservation(deleteId);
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
