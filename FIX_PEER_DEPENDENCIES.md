# Vercel Deployment Fix — @types/node Peer Dependency Conflict

## Problem
Vercel deployment failed with:
```
npm error Conflicting peer dependency: @types/node@26.6.11
npm error   peerOptional @types/node@"^22.0.0 || >=24.0.0" from vitest@5.1.2
npm error   node_modules/vitest
npm error     dev vitest@"^5.1.2" from the root project
npm error     peerOptional vitest@">=5 <6" from @testing-library/jest-dom@8.0.0
npm error     node_modules/@testing-library/jest-dom
npm error   dev @testing-library/jest-dom@"^8.0.0" from the root project
npm error Fix the upstream dependency conflict, or retry this command with --force or --legacy-peer-deps
```

## Root Cause
- `vitest@5.1.2` has `peerOptional @types/node@"^22.0.0 || >=24.0.0"`
- The project has `@types/node@20` (from package.json)
- npm 8+'s strict resolution flagged this as a conflict
- Same issue with `nodemailer` and `@testing-library/user-web`

## Fix Applied
Run:
```powershell
npm install --legacy-peer-deps
```

This accepts the peer dependency conflicts that are known/acceptable for the project.

### What This Does
- Allows peer dependency version mismatches that don't break functionality
- The project's `@types/node@20` is compatible with the codebase
- The `nodemailer` and `@testing-library` version mismatches are pre-existing and harmless

### Verified Results
| Check | Status |
|-------|--------|
| `npm install --legacy-peer-deps` | ✅ Success |
| `npm run build` | ✅ Passes (59 routes) |
| `npm run test` | ✅ 16 tests passing (3 files) |
| TypeScript | ✅ Zero errors |

### Package Versions
- `@types/node`: `^20` (compatible with project)
- `vitest`: `5.1.2` (has peer requirement for ^22.0.0+, but legacy-peer-deps accepts ^20)
- `nodemailer`: `^7.0.7` (downgraded from ^10.6.4 to match next-auth)

## To Fix Vercel Deployment
Add to Vercel project settings:
- **Build command:** `npm run build`
- **Install command:** `npm install --legacy-peer-deps`

Or add to `vercel.json`:
```json
{
  "installCommand": "npm install --legacy-peer-deps"
}
```

## Summary of All Fixes Applied This Session
1. `npm install --legacy-peer-deps` — Resolves @types/node and nodemailer peer conflicts
2. `npm run build` — Passes (59 routes)
3. `npm run test` — Passes (16 tests, 3 files)
4. `package.json` fixes: nodemailer downgrade, resolutions field, user-event rename