# Backlog

> Requirements agreed for the next BRD version. Not in scope until that BRD is approved.

## Attendance machine import

- Employees check in on the web or on an attendance machine. People at a construction site have no machine, so the web stays.
- HR uploads the Excel or CSV file that the machine vendor's software exports, and picks the columns for employee code and date-time. Any brand works this way; no real-time link to the machine.
- The employee code on the machine is the employee code in Emmaworks. No new field.
- The first punch of a day is the check-in, the last is the check-out. Status comes from the shifts and working calendar of BRD v1.5.1 and v1.5.2.
- A day with both web and machine data takes the machine data.
- Open: what HR sees for rows whose employee code matches no employee; re-importing a file that overlaps an earlier one.
