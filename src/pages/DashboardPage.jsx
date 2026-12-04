import React, { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Grid, LinearProgress, List, ListItem,
  ListItemText, Paper, Typography, useTheme,
} from '@mui/material';
import ComputerIcon from '@mui/icons-material/Computer';
import BuildIcon from '@mui/icons-material/Build';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import ScheduleIcon from '@mui/icons-material/Schedule';
import HistoryIcon from '@mui/icons-material/History';
import { Link as RouterLink } from 'react-router-dom';
import { useStore } from '../store/useStore';
import { api } from '../api/client';
import StatCard from '../components/StatCard';

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function EmptyMessage({ children }) {
  return <Box className="empty-state"><Typography variant="body2" color="text.secondary">{children}</Typography></Box>;
}

function formatRemaining(seconds) {
  if (seconds <= 0) return 'Available now';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  if (days > 0) return `Available in ${days}d ${hours % 24}h`;
  if (hours > 0) return `Available in ${hours}h ${minutes}m`;
  if (minutes > 0) return `Available in ${minutes}m ${remainingSeconds}s`;
  return `Available in ${remainingSeconds}s`;
}

function formatReservationDateTime(value, today) {
  const date = value.slice(0, 10);
  return date === today ? value.slice(11, 16) : `${date} ${value.slice(11, 16)}`;
}

function Panel({ title, action, children }) {
  const theme = useTheme();
  return (
    <Paper
      elevation={0}
      sx={{
        height: '100%',
        minWidth: 0,
        p: { xs: 2, sm: 2.5 },
        borderRadius: 3,
        border: `1px solid ${theme.palette.divider}`,
        background: theme.palette.background.paper,
      }}
    >
      <Box display="flex" alignItems="center" justifyContent="space-between" gap={1} mb={1.5}>
        <Typography variant="h6" fontWeight={700} fontSize="1rem">{title}</Typography>
        {action}
      </Box>
      {children}
    </Paper>
  );
}

export default function DashboardPage() {
  const theme = useTheme();
  const { computers, reservations, maintenanceJobs, usageLogs, loading, error, currentUser } = useStore();
  const isStaff = currentUser?.role === 'staff';
  const isStudent = currentUser?.role === 'student';
  const isAdmin = currentUser?.role === 'admin';
  const [reservedPCs, setReservedPCs] = useState([]);
  const [labAvailability, setLabAvailability] = useState([]);
  const [upcomingLabs, setUpcomingLabs] = useState([]);
  const [availabilityError, setAvailabilityError] = useState('');
  const [clock, setClock] = useState(Date.now());
  const today = localDateString();

  useEffect(() => {
    if (!isStudent) return undefined;
    let active = true;

    const loadAvailability = async () => {
      try {
        const data = await api.get('/reservations/availability');
        if (active) {
          setReservedPCs(data.items.map((item) => ({ ...item, fetchedAt: Date.now() })));
          setAvailabilityError('');
        }
      } catch (err) {
        if (active) setAvailabilityError(err.message);
      }
    };

    loadAvailability();
    const refreshInterval = window.setInterval(loadAvailability, 30000);
    const clockInterval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
      window.clearInterval(clockInterval);
    };
  }, [isStudent]);

  useEffect(() => {
    if (!isStaff) return undefined;
    let active = true;

    const loadAvailability = async () => {
      try {
        const data = await api.get('/lab-reservations/availability');
        if (active) {
          setLabAvailability(data.items.map((item) => ({ ...item, fetchedAt: Date.now() })));
          setUpcomingLabs(data.upcoming.map((item) => ({ ...item, fetchedAt: Date.now() })));
          setAvailabilityError('');
        }
      } catch (err) {
        if (active) setAvailabilityError(err.message);
      }
    };

    loadAvailability();
    const refreshInterval = window.setInterval(loadAvailability, 30000);
    const clockInterval = window.setInterval(() => setClock(Date.now()), 1000);
    return () => {
      active = false;
      window.clearInterval(refreshInterval);
      window.clearInterval(clockInterval);
    };
  }, [isStaff]);

  const available = computers.filter((computer) => computer.status === 'Available').length;
  const availableComputers = computers
    .filter((computer) => computer.status === 'Available')
    .slice(0, 6);
  const activeSessions = computers.filter((computer) => computer.currentUser).length;
  const maintenance = computers.filter((computer) => computer.status === 'Under Maintenance').length;
  const todayReservations = reservations.filter(
    (reservation) => reservation.date === today && reservation.status !== 'Cancelled'
  ).length;
  const openMaintenance = maintenanceJobs.filter(
    (job) => job.status === 'Scheduled' || job.status === 'In Progress'
  ).length;
  const recentLogs = [...usageLogs]
    .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`))
    .slice(0, 5);
  const statusColor = (status) => ({
    Available: 'success',
    'In Use': 'warning',
    'Under Maintenance': 'error',
    'Out of Service': 'default',
  }[status] || 'default');

  return (
    <Box>
      <Box className="page-header">
        <Box>
          <Typography className="page-title">
            {isStudent ? `Welcome, ${currentUser?.name || 'Student'}` : 'Dashboard'}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {isStudent ? 'Your computer reservations and available PCs' : 'Laboratory activity at a glance'}
          </Typography>
        </Box>
        <Chip label="Live Status" color="success" size="small" variant="outlined" />
      </Box>

      {loading && <LinearProgress sx={{ mb: 2, borderRadius: 1 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {availabilityError && <Alert severity="error" sx={{ mb: 2 }}>{availabilityError}</Alert>}

      <Box className={`stat-cards${isStudent ? ' student-stat-cards' : ''}${isStaff ? ' staff-stat-cards' : ''}`}>
        {isStaff ? (
          <>
            <Panel title="Upcoming Confirmed Lab Availability">
              {availabilityError ? (
                <Alert severity="error">{availabilityError}</Alert>
              ) : upcomingLabs.length === 0 ? (
                <EmptyMessage>No confirmed upcoming lab reservations.</EmptyMessage>
              ) : (
                upcomingLabs.map((lab) => {
                  const secondsRemaining = Math.max(
                    0,
                    lab.secondsRemaining - Math.floor((clock - lab.fetchedAt) / 1000)
                  );
                  return (
                    <Box
                      key={`${lab.laboratoryId}-${lab.availableAt}`}
                      display="flex"
                      justifyContent="space-between"
                      alignItems="center"
                      gap={2}
                      py={1.1}
                      sx={{ borderBottom: `1px solid ${theme.palette.divider}`, '&:last-child': { borderBottom: 0 } }}
                    >
                      <Typography variant="body2" fontWeight={600} noWrap>{lab.laboratoryName}</Typography>
                      <Box textAlign="right">
                        <Typography variant="body2" color={lab.isCurrentlyReserved ? 'warning.main' : 'text.primary'}>
                          {lab.isCurrentlyReserved
                            ? formatRemaining(secondsRemaining)
                            : `Reservation starts ${formatReservationDateTime(lab.reservationStartsAt, today)}`}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {lab.isCurrentlyReserved ? 'Available at' : 'Available after'} {formatReservationDateTime(lab.availableAt, today)}
                          {!lab.isCurrentlyReserved && ` · ${formatRemaining(secondsRemaining).replace('Available in ', '')}`}
                        </Typography>
                      </Box>
                    </Box>
                  );
                })
              )}
            </Panel>
            <StatCard label="Available Labs" value={labAvailability.filter((lab) => lab.availableNow).length} icon={<EventAvailableIcon />} color="#168A52" sub="Operational and unreserved now" />
            <StatCard label="Available PCs" value={available} icon={<ComputerIcon />} color="#168A52" sub={`${computers.length} ready to reserve`} />
            <StatCard label="Total Reservations" value={reservations.length} icon={<ScheduleIcon />} color={theme.palette.primary.main} sub="Your computer reservations" />
          </>
        ) : (
          <>
            <StatCard label="Available PCs" value={available} icon={<ComputerIcon />} color="#168A52" sub={`of ${computers.length} registered`} />
            {!isStudent && <StatCard label="Active Sessions" value={activeSessions} icon={<ComputerIcon />} color="#B77900" sub="Computers currently in use" />}
            {!isStudent && <StatCard label="Under Maintenance" value={maintenance} icon={<BuildIcon />} color="#D14343" sub="Unavailable for use" />}
            {isStudent
              ? <StatCard label="My Reservations" value={reservations.filter((r) => r.status !== 'Cancelled').length} icon={<EventAvailableIcon />} color={theme.palette.primary.main} sub="Pending and confirmed" />
              : <StatCard label="Today's Reservations" value={todayReservations} icon={<EventAvailableIcon />} color={theme.palette.primary.main} sub="Not cancelled" />}
            {isAdmin && <StatCard label="Open Maintenance Jobs" value={openMaintenance} icon={<ScheduleIcon />} color="#7C3AED" sub="Scheduled or in progress" />}
            {isAdmin && <StatCard label="Usage Sessions" value={usageLogs.length} icon={<HistoryIcon />} color="#2878B8" sub="Recorded sessions" />}
          </>
        )}
      </Box>

      <Grid container spacing={2.5} alignItems="stretch">
        <Grid item xs={12} lg={6}>
          <Panel
            title={isStudent ? 'Upcoming Available PCs' : 'Computer Status'}
            action={<Button component={RouterLink} to="/computers" size="small">View all</Button>}
          >
            {(isStudent ? availableComputers : computers.slice(0, 6)).length === 0 ? (
              <EmptyMessage>{isStudent ? 'No available PCs right now.' : 'No computers have been registered yet.'}</EmptyMessage>
            ) : (
              (isStudent ? availableComputers : computers.slice(0, 6)).map((computer) => (
                <Box
                  key={computer.id}
                  display="flex"
                  justifyContent="space-between"
                  alignItems="center"
                  gap={2}
                  py={1.1}
                  sx={{ borderBottom: `1px solid ${theme.palette.divider}`, '&:last-child': { borderBottom: 0 } }}
                >
                  <Box minWidth={0}>
                    <Typography variant="body2" fontWeight={600} noWrap>{computer.name}</Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {computer.laboratoryName || computer.location}
                    </Typography>
                  </Box>
                  <Chip label={computer.status} size="small" color={statusColor(computer.status)} variant="outlined" />
                </Box>
              ))
            )}
          </Panel>
        </Grid>

        {isAdmin && (
          <Grid item xs={12} lg={6}>
            <Panel title="Recent Usage Logs" action={<Button component={RouterLink} to="/logs" size="small">View logs</Button>}>
              {recentLogs.length === 0 ? (
                <EmptyMessage>No usage sessions have been recorded.</EmptyMessage>
              ) : (
                <List disablePadding>
                  {recentLogs.map((log) => (
                    <ListItem
                      key={log.id}
                      disableGutters
                      sx={{ py: 1.1, borderBottom: `1px solid ${theme.palette.divider}`, '&:last-child': { borderBottom: 0 } }}
                    >
                      <ListItemText
                        sx={{ minWidth: 0, my: 0 }}
                        primary={<Typography variant="body2" fontWeight={600} noWrap>{log.user} · {log.computerName}</Typography>}
                        secondary={<Typography variant="caption" color="text.secondary" noWrap>{log.date} · {log.startTime}–{log.endTime} · {log.purpose}</Typography>}
                      />
                    </ListItem>
                  ))}
                </List>
              )}
            </Panel>
          </Grid>
        )}

        {isStudent && (
          <Grid item xs={12} lg={6}>
            <Panel
              title="Upcoming Confirmed PC Availability"
              action={<Button component={RouterLink} to="/computers" size="small">View all PCs</Button>}
            >
              {availabilityError ? (
                <Alert severity="error">{availabilityError}</Alert>
              ) : reservedPCs.length === 0 ? (
                <EmptyMessage>No upcoming PC reservations.</EmptyMessage>
              ) : (
                reservedPCs.map((computer) => {
                  const secondsRemaining = Math.max(
                    0,
                    computer.secondsRemaining - Math.floor((clock - computer.fetchedAt) / 1000)
                  );
                  return (
                    <Box
                      key={computer.computerId}
                      display="flex"
                      justifyContent="space-between"
                      alignItems="center"
                      gap={2}
                      py={1.1}
                      sx={{ borderBottom: `1px solid ${theme.palette.divider}`, '&:last-child': { borderBottom: 0 } }}
                    >
                      <Typography variant="body2" fontWeight={600} noWrap>{computer.computerName}</Typography>
                      <Box textAlign="right">
                        <Typography variant="body2" color={computer.isCurrentlyReserved ? 'warning.main' : 'text.primary'}>
                          {computer.isCurrentlyReserved
                            ? formatRemaining(secondsRemaining)
                            : `Reservation starts ${formatReservationDateTime(computer.reservationStartsAt, today)}`}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {computer.isCurrentlyReserved ? 'Available at' : 'Available after'} {formatReservationDateTime(computer.availableAt, today)}
                          {!computer.isCurrentlyReserved && ` · ${formatRemaining(secondsRemaining).replace('Available in ', '')}`}
                        </Typography>
                      </Box>
                    </Box>
                  );
                })
              )}
            </Panel>
          </Grid>
        )}

      </Grid>
    </Box>
  );
}
