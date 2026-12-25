# Spesifikasi Keamanan AmanahWarung (`firestore.rules`)

## 1. Invarian Data Utama
1. Hanya Pemilik terverifikasi (`palodemraya@gmail.com` atau terdaftar di `/admins/{uid}`) yang dapat membuat/menghapus cabang, mengubah bagi hasil/sewa/gaji, mengunci periode opname, memverifikasi nota, dan membaca `ownerSettings`, `staffSalaries`, serta `ownerExpenses`.
2. Penjaga (Karyawan) terverifikasi hanya dapat mengakses cabang yang `keeperEmail`-nya cocok persis dengan email Google terverifikasi miliknya.
3. Penjaga tidak pernah bisa menghapus transaksi lama, mengubah `verifiedByOwner`, mengunci periode, memanipulasi `status` rekonsiliasi/opname menjadi `verified`, atau membaca data gaji/sewa/tabungan sisih Pemilik.
4. Seluruh transaksi baru dari Penjaga ditolak jika `branch.periodLocked == true`.
5. Foto nota kulakan terkompresi disimpan pada dokumen write-once `/receipts/{receiptId}` dengan batas maksimum 280.000 karakter.

## 2. Daftar Uji Red Team ("Dirty Dozen" Payloads)
1. **Identity Spoofing pada Branch Create**: Penjaga mencoba membuat `/branches/b1` dengan `ownerId` milik Pemilik → ditolak oleh `isOwnerAccount()`.
2. **Email Spoofing (`email_verified: false`)**: Pengguna dengan email `palodemraya@gmail.com` tetapi `email_verified: false` mencoba membaca `ownerSettings` → ditolak oleh `isVerified()`.
3. **Cross-Branch List Scraping**: Penjaga Cabang A menjalankan query `list` ke `/branches` tanpa filter email miliknya → ditolak oleh `existing().keeperEmail == authEmail()`.
4. **Confidential Read Leak (`ownerSettings`)**: Penjaga Cabang A membaca `/branches/cabang-a/ownerSettings/main` → ditolak oleh `isBranchOwner(branchId)`.
5. **Salary Read Leak (`staffSalaries`)**: Penjaga Cabang A membaca `/branches/cabang-a/staffSalaries/staff-1` → ditolak oleh `isBranchOwner(branchId)`.
6. **Shadow Field Injection**: Penjaga mengirim transaksi kulakan dengan field tambahan `isAdmin: true` → ditolak oleh `data.keys().hasOnly(...)`.
7. **Self-Verification Fraud**: Penjaga membuat transaksi dengan `verifiedByOwner: true` → ditolak oleh `incoming().verifiedByOwner == false`.
8. **Ledger Deletion by Keeper**: Penjaga mencoba menghapus `/branches/cabang-a/transactions/tx-1` → ditolak oleh `allow delete: if isBranchOwner(branchId)`.
9. **Locked Period Mutation**: Penjaga mencatat transaksi saat `periodLocked == true` → ditolak oleh `isBranchOpen(branchId)`.
10. **Opname Self-Verify**: Penjaga membuat sesi opname dengan `status: 'verified'` → ditolak oleh `incoming().status == 'submitted'`.
11. **ID Poisoning**: Penyerang menulis dokumen dengan ID `abc/../../bad` atau panjang > 128 karakter → ditolak oleh `isValidId()`.
12. **Client Timestamp Tampering**: Penyerang mengirim `createdAt` masa lalu saat membuat transaksi → ditolak oleh `incoming().createdAt == request.time`.
