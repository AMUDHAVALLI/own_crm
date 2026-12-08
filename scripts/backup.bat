@echo off
REM Daily CRM database backup for Windows Task Scheduler.
REM Schedule this at 02:00 with:
REM   schtasks /Create /SC DAILY /TN "CRM Backup" /TR "D:\Personal\Projects\CRM\scripts\backup.bat" /ST 02:00
cd /d "%~dp0.."
call npm run backup
