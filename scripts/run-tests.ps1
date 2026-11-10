# Run all unit, integration, and E2E tests for AdaptiveAuth
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host " Running AdaptiveAuth Complete Test Suite " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

Write-Host "`n1. Running Deno Unit & Integration Tests..." -ForegroundColor Yellow
deno test --allow-all

Write-Host "`n2. Running End-to-End Definition of Done Test..." -ForegroundColor Yellow
node tests/e2e_demo_test.js

Write-Host "`nAll tests completed!" -ForegroundColor Green
