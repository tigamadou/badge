-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `password` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `isStaff` BOOLEAN NOT NULL DEFAULT false,
    `staffRole` ENUM('SUPER_ADMIN', 'STAFF_ADMIN', 'STAFF_SUPPORT', 'STAFF_OBSERVER') NULL,
    `platformRoleId` VARCHAR(191) NULL,
    `inviteToken` VARCHAR(191) NULL,
    `inviteTokenExpiry` DATETIME(3) NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `emailVerifiedAt` DATETIME(3) NULL,
    `emailVerifyToken` VARCHAR(191) NULL,
    `emailVerifyTokenExpiry` DATETIME(3) NULL,
    `passwordResetToken` VARCHAR(191) NULL,
    `passwordResetExpiry` DATETIME(3) NULL,
    `firstName` VARCHAR(191) NULL,
    `lastName` VARCHAR(191) NULL,
    `structure` VARCHAR(191) NULL,
    `photo` VARCHAR(191) NULL,
    `idDocumentType` VARCHAR(191) NULL,
    `idDocumentNumber` VARCHAR(191) NULL,
    `idDocument` VARCHAR(191) NULL,
    `participantProfileCompletedAt` DATETIME(3) NULL,
    `blocked` BOOLEAN NOT NULL DEFAULT false,
    `blockedReason` VARCHAR(191) NULL,
    `profileStatus` ENUM('INCOMPLETE', 'PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'INCOMPLETE',
    `lastLoginAt` DATETIME(3) NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    UNIQUE INDEX `User_inviteToken_key`(`inviteToken`),
    UNIQUE INDEX `User_emailVerifyToken_key`(`emailVerifyToken`),
    UNIQUE INDEX `User_passwordResetToken_key`(`passwordResetToken`),
    INDEX `User_platformRoleId_idx`(`platformRoleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Organization` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `legalName` VARCHAR(191) NULL,
    `slug` VARCHAR(191) NOT NULL,
    `addressLine1` VARCHAR(191) NULL,
    `addressLine2` VARCHAR(191) NULL,
    `postalCode` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `country` VARCHAR(191) NULL,
    `taxId` VARCHAR(191) NULL,
    `website` VARCHAR(191) NULL,
    `logo` VARCHAR(191) NULL,
    `contactEmail` VARCHAR(191) NULL,
    `contactPhone` VARCHAR(191) NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `badgeTemplateId` VARCHAR(191) NULL,

    UNIQUE INDEX `Organization_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrgMembership` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NOT NULL,
    `role` ENUM('OWNER', 'MANAGER', 'AUDITOR') NULL,
    `roleId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrgMembership_orgId_idx`(`orgId`),
    INDEX `OrgMembership_roleId_idx`(`roleId`),
    UNIQUE INDEX `OrgMembership_userId_orgId_key`(`userId`, `orgId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Event` (
    `id` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `location` VARCHAR(191) NOT NULL,
    `date` DATETIME(3) NOT NULL,
    `endDate` DATETIME(3) NULL,
    `description` TEXT NULL,
    `logo` VARCHAR(191) NULL,
    `securityInstructions` JSON NULL,
    `banner` VARCHAR(191) NULL,
    `logoOriginal` VARCHAR(191) NULL,
    `bannerOriginal` VARCHAR(191) NULL,
    `logoWidth` INTEGER NULL,
    `logoHeight` INTEGER NULL,
    `bannerWidth` INTEGER NULL,
    `bannerHeight` INTEGER NULL,
    `templateOptions` JSON NULL,
    `registrationOpen` BOOLEAN NOT NULL DEFAULT false,
    `badgeTemplateId` VARCHAR(191) NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Event_slug_key`(`slug`),
    INDEX `Event_orgId_idx`(`orgId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EventMembership` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `role` ENUM('ADMIN', 'OPERATOR', 'PRINTER', 'VIEWER') NULL,
    `roleId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EventMembership_eventId_idx`(`eventId`),
    INDEX `EventMembership_roleId_idx`(`roleId`),
    UNIQUE INDEX `EventMembership_userId_eventId_key`(`userId`, `eventId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Category` (
    `id` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `color` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL,
    `neutralBadge` BOOLEAN NOT NULL DEFAULT false,
    `anonymous` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `Category_eventId_number_key`(`eventId`, `number`),
    UNIQUE INDEX `Category_eventId_name_key`(`eventId`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `CategoryTemplate` (
    `id` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `color` VARCHAR(191) NOT NULL,
    `number` INTEGER NOT NULL,
    `neutralBadge` BOOLEAN NOT NULL DEFAULT false,
    `anonymous` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `CategoryTemplate_orgId_idx`(`orgId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Registration` (
    `id` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `categoryId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `badgePrinted` BOOLEAN NOT NULL DEFAULT false,
    `badgePrintedAt` DATETIME(3) NULL,
    `allAccessGranted` BOOLEAN NOT NULL DEFAULT false,
    `rejectionReason` VARCHAR(191) NULL,
    `rejectionReasonId` VARCHAR(191) NULL,
    `rejectionDetails` TEXT NULL,
    `snapshotFirstName` VARCHAR(191) NOT NULL,
    `snapshotLastName` VARCHAR(191) NOT NULL,
    `snapshotEmail` VARCHAR(191) NOT NULL,
    `snapshotStructure` VARCHAR(191) NOT NULL,
    `snapshotPhoto` VARCHAR(191) NOT NULL,
    `snapshotIdDocumentType` VARCHAR(191) NOT NULL,
    `snapshotIdDocumentNumber` VARCHAR(191) NOT NULL,
    `snapshotIdDocument` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Registration_eventId_idx`(`eventId`),
    INDEX `Registration_categoryId_idx`(`categoryId`),
    INDEX `Registration_status_idx`(`status`),
    UNIQUE INDEX `Registration_userId_eventId_key`(`userId`, `eventId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ProfileSubmission` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `photo` VARCHAR(191) NOT NULL,
    `idDocumentType` VARCHAR(191) NOT NULL,
    `idDocumentNumber` VARCHAR(191) NOT NULL,
    `idDocument` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
    `rejectionReasonId` VARCHAR(191) NULL,
    `rejectionReasonLabel` VARCHAR(191) NULL,
    `rejectionDetails` TEXT NULL,
    `reviewedById` VARCHAR(191) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ProfileSubmission_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `ProfileSubmission_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RejectionReason` (
    `id` VARCHAR(191) NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `scope` ENUM('PROFILE', 'REGISTRATION', 'BOTH') NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `RejectionReason_archived_scope_idx`(`archived`, `scope`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `InstalledBadgeTemplate` (
    `id` VARCHAR(191) NOT NULL,
    `family` VARCHAR(191) NOT NULL,
    `version` INTEGER NOT NULL,
    `label` VARCHAR(191) NOT NULL,
    `description` TEXT NOT NULL,
    `pages` INTEGER NOT NULL,
    `pageWidthPx` DOUBLE NOT NULL,
    `pageHeightPx` DOUBLE NOT NULL,
    `layout` JSON NOT NULL,
    `bindings` JSON NOT NULL,
    `assetPrefix` VARCHAR(191) NOT NULL,
    `previewPath` VARCHAR(191) NULL,
    `proofPath` VARCHAR(191) NULL,
    `formatVersion` INTEGER NOT NULL,
    `installedById` VARCHAR(191) NOT NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `InstalledBadgeTemplate_archived_idx`(`archived`),
    UNIQUE INDEX `InstalledBadgeTemplate_family_version_key`(`family`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlockedEmail` (
    `id` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NULL,
    `email` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `BlockedEmail_email_idx`(`email`),
    UNIQUE INDEX `BlockedEmail_eventId_email_key`(`eventId`, `email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BlockedDocument` (
    `id` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NULL,
    `documentNumber` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `BlockedDocument_documentNumber_idx`(`documentNumber`),
    UNIQUE INDEX `BlockedDocument_eventId_documentNumber_key`(`eventId`, `documentNumber`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PlatformSettings` (
    `id` VARCHAR(191) NOT NULL DEFAULT 'singleton',
    `smtpHost` VARCHAR(191) NOT NULL DEFAULT '',
    `smtpPort` INTEGER NOT NULL DEFAULT 587,
    `smtpFrom` VARCHAR(191) NOT NULL DEFAULT 'noreply@badge.local',
    `smtpUser` VARCHAR(191) NOT NULL DEFAULT '',
    `smtpPassword` VARCHAR(191) NOT NULL DEFAULT '',
    `smtpSecure` BOOLEAN NOT NULL DEFAULT false,
    `recaptchaEnabled` BOOLEAN NOT NULL DEFAULT false,
    `recaptchaSiteKey` VARCHAR(191) NOT NULL DEFAULT '',
    `recaptchaSecretKey` VARCHAR(191) NOT NULL DEFAULT '',
    `badgeTemplateId` VARCHAR(191) NOT NULL DEFAULT '',
    `onsitePrintTemplateIds` JSON NULL,
    `onsitePrinterNote` TEXT NULL,
    `onsiteDefaultMarginPercent` INTEGER NOT NULL DEFAULT 10,
    `subscriptionRights` JSON NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EventSettings` (
    `id` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `contactEmail` VARCHAR(191) NULL,
    `contactPhone` VARCHAR(191) NULL,

    UNIQUE INDEX `EventSettings_eventId_key`(`eventId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ActivityLog` (
    `id` VARCHAR(191) NOT NULL,
    `type` ENUM('ROLE_CREATED', 'ROLE_UPDATED', 'ROLE_ARCHIVED', 'ROLE_RESTORED', 'USER_PERMISSIONS_CHANGED', 'EVENT_IMAGE_UPDATED', 'PAYMENT_PRORATA_MISMATCH', 'PRINT_REQUEST_SUBMITTED', 'PRINT_REQUEST_UPDATED', 'PRINT_REQUEST_QUOTED', 'PRINT_REQUEST_ACCEPTED', 'PRINT_REQUEST_REOPENED', 'PRINT_REQUEST_STATUS_CHANGED', 'PRINT_REQUEST_CANCELLED', 'PRINT_REQUEST_REJECTED', 'PRINT_REQUEST_MARKED_PAID', 'PRINT_REQUEST_MARGIN_RAISED', 'PRINT_CREDIT_APPLIED', 'PRINT_CREDIT_EARNED', 'PRINT_REQUEST_SUPPLEMENT_CREATED', 'PRINT_LAYOUT_CREATED', 'PRINT_LAYOUT_UPDATED', 'PRINT_LAYOUT_ARCHIVED', 'PRINT_SHEETS_GENERATED', 'PRINT_PRODUCT_CREATED', 'PRINT_PRODUCT_UPDATED', 'PRINT_PRODUCT_ARCHIVED', 'REGISTRATION_CREATED', 'REGISTRATION_APPROVED', 'REGISTRATION_REJECTED', 'REGISTRATION_UPDATED', 'REGISTRATION_DELETED', 'REGISTRATION_RESUBMITTED', 'REGISTRATION_SNAPSHOT_REFRESHED', 'BADGE_PRINTED', 'BADGE_BATCH_PRINTED', 'BADGE_ALL_ACCESS_TOGGLED', 'BADGE_EXPORTED', 'BADGE_BATCH_EXPORTED', 'BADGE_SCANNED', 'USER_CREATED', 'USER_UPDATED', 'USER_DELETED', 'USER_PASSWORD_SET', 'USER_LOGIN', 'CATEGORY_CREATED', 'CATEGORY_UPDATED', 'CATEGORY_DELETED', 'CATEGORY_TEMPLATE_CREATED', 'CATEGORY_TEMPLATE_UPDATED', 'CATEGORY_TEMPLATE_DELETED', 'ORG_CREATED', 'ORG_UPDATED', 'ORG_ARCHIVED', 'ORG_RESTORED', 'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_ARCHIVED', 'EVENT_RESTORED', 'EVENT_REGISTRATION_OPENED', 'EVENT_REGISTRATION_CLOSED', 'MEMBERSHIP_ADDED', 'MEMBERSHIP_REMOVED', 'MEMBERSHIP_ROLE_CHANGED', 'PLATFORM_SETTINGS_UPDATED', 'EVENT_SETTINGS_UPDATED', 'USER_REGISTERED', 'USER_EMAIL_VERIFIED', 'USER_PASSWORD_RESET_REQUESTED', 'USER_PASSWORD_RESET_COMPLETED', 'USER_PROFILE_UPDATED', 'USER_BLOCKED', 'USER_UNBLOCKED', 'ORG_DELETED', 'PLATFORM_BLOCKED_EMAIL_ADDED', 'PLATFORM_BLOCKED_EMAIL_REMOVED', 'PLATFORM_BLOCKED_DOCUMENT_ADDED', 'PLATFORM_BLOCKED_DOCUMENT_REMOVED', 'PLAN_CREATED', 'PLAN_UPDATED', 'SUBSCRIPTION_CREATED', 'SUBSCRIPTION_UPDATED', 'QUOTA_BYPASS', 'PROFILE_SUBMITTED', 'PROFILE_APPROVED', 'PROFILE_REJECTED', 'REJECTION_REASON_CREATED', 'REJECTION_REASON_UPDATED', 'REJECTION_REASON_ARCHIVED', 'BADGE_TEMPLATE_INSTALLED', 'BADGE_TEMPLATE_ARCHIVED', 'JOB_RETRIED', 'JOB_CANCELLED', 'PAYMENT_INITIATED', 'PAYMENT_APPROVED', 'PAYMENT_FAILED') NOT NULL,
    `userId` VARCHAR(191) NULL,
    `orgId` VARCHAR(191) NULL,
    `eventId` VARCHAR(191) NULL,
    `targetId` VARCHAR(191) NULL,
    `details` JSON NULL,
    `staffActor` BOOLEAN NOT NULL DEFAULT false,
    `ipAddress` VARCHAR(191) NULL,
    `userAgent` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ActivityLog_type_idx`(`type`),
    INDEX `ActivityLog_orgId_idx`(`orgId`),
    INDEX `ActivityLog_eventId_idx`(`eventId`),
    INDEX `ActivityLog_userId_idx`(`userId`),
    INDEX `ActivityLog_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Plan` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `maxEvents` INTEGER NULL,
    `maxParticipantsPerEvent` INTEGER NULL,
    `period` ENUM('MONTHLY', 'ANNUAL') NOT NULL DEFAULT 'MONTHLY',
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `price` INTEGER NULL,
    `publicVisible` BOOLEAN NOT NULL DEFAULT false,
    `position` INTEGER NOT NULL DEFAULT 0,
    `description` TEXT NULL,
    `features` JSON NULL,
    `highlighted` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Plan_name_key`(`name`),
    INDEX `Plan_publicVisible_position_idx`(`publicVisible`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Subscription` (
    `id` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NOT NULL,
    `planId` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'ACTIVE',
    `startDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `endDate` DATETIME(3) NULL,
    `overrideMaxEvents` INTEGER NULL,
    `overrideMaxParticipantsPerEvent` INTEGER NULL,
    `scheduledPlanId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Subscription_orgId_key`(`orgId`),
    INDEX `Subscription_planId_idx`(`planId`),
    INDEX `Subscription_scheduledPlanId_idx`(`scheduledPlanId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `SubscriptionReminder` (
    `id` VARCHAR(191) NOT NULL,
    `subscriptionId` VARCHAR(191) NOT NULL,
    `endDate` DATETIME(3) NOT NULL,
    `daysBefore` INTEGER NOT NULL,
    `sentAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `SubscriptionReminder_subscriptionId_endDate_daysBefore_key`(`subscriptionId`, `endDate`, `daysBefore`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Payment` (
    `id` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NOT NULL,
    `purpose` ENUM('SUBSCRIPTION', 'PRINT_REQUEST') NOT NULL DEFAULT 'SUBSCRIPTION',
    `planId` VARCHAR(191) NULL,
    `printRequestId` VARCHAR(191) NULL,
    `userId` VARCHAR(191) NULL,
    `amount` INTEGER NOT NULL,
    `currency` VARCHAR(191) NOT NULL DEFAULT 'XOF',
    `status` ENUM('PENDING', 'APPROVED', 'DECLINED', 'CANCELED', 'EXPIRED') NOT NULL DEFAULT 'PENDING',
    `fedapayTransactionId` INTEGER NULL,
    `fedapayReference` VARCHAR(191) NULL,
    `mode` ENUM('IMMEDIATE', 'EXTENSION', 'SCHEDULED') NULL,
    `listPrice` INTEGER NULL,
    `prorataCredit` INTEGER NULL,
    `coversFrom` DATETIME(3) NULL,
    `coversTo` DATETIME(3) NULL,
    `approvedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Payment_fedapayTransactionId_key`(`fedapayTransactionId`),
    INDEX `Payment_orgId_createdAt_idx`(`orgId`, `createdAt`),
    INDEX `Payment_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `Payment_planId_idx`(`planId`),
    INDEX `Payment_printRequestId_status_idx`(`printRequestId`, `status`),
    INDEX `Payment_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Job` (
    `id` VARCHAR(191) NOT NULL,
    `type` ENUM('EMAIL') NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `priority` INTEGER NOT NULL DEFAULT 0,
    `payload` JSON NOT NULL,
    `kind` VARCHAR(191) NOT NULL,
    `recipient` VARCHAR(191) NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `maxAttempts` INTEGER NOT NULL DEFAULT 5,
    `runAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lockedAt` DATETIME(3) NULL,
    `lockedBy` VARCHAR(191) NULL,
    `lastError` TEXT NULL,
    `completedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Job_status_runAt_priority_idx`(`status`, `runAt`, `priority`),
    INDEX `Job_type_createdAt_idx`(`type`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Notification` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `type` ENUM('REGISTRATION_CREATED', 'REGISTRATION_RESUBMITTED', 'REGISTRATION_APPROVED', 'REGISTRATION_REJECTED', 'BADGE_PRINTED', 'PROFILE_SUBMITTED', 'PROFILE_APPROVED', 'PROFILE_REJECTED', 'ORG_MEMBERSHIP_ADDED', 'EVENT_MEMBERSHIP_ADDED', 'MEMBERSHIP_ROLE_CHANGED', 'EVENT_REGISTRATION_OPENED', 'EVENT_REGISTRATION_CLOSED', 'ORG_CREATED', 'SUBSCRIPTION_CHANGED', 'QUOTA_EXCEEDED', 'EMAIL_FAILED', 'SUBSCRIPTION_EXPIRING', 'PRINT_REQUEST_SUBMITTED', 'PRINT_REQUEST_QUOTED', 'PRINT_REQUEST_MESSAGE', 'PRINT_REQUEST_STATUS_CHANGED') NOT NULL,
    `scope` ENUM('PLATFORM', 'ORG', 'EVENT', 'PARTICIPANT') NOT NULL,
    `orgId` VARCHAR(191) NULL,
    `eventId` VARCHAR(191) NULL,
    `title` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `href` VARCHAR(191) NULL,
    `links` JSON NULL,
    `readAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `Notification_userId_readAt_createdAt_idx`(`userId`, `readAt`, `createdAt`),
    INDEX `Notification_userId_scope_createdAt_idx`(`userId`, `scope`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintSheetLayout` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `sheetWidth` INTEGER NOT NULL,
    `sheetHeight` INTEGER NOT NULL,
    `sheetOrientation` ENUM('PORTRAIT', 'LANDSCAPE') NOT NULL,
    `marginTop` INTEGER NOT NULL,
    `marginRight` INTEGER NOT NULL,
    `marginBottom` INTEGER NOT NULL,
    `marginLeft` INTEGER NOT NULL,
    `gapHorizontal` INTEGER NOT NULL,
    `gapVertical` INTEGER NOT NULL,
    `badgeOrientation` ENUM('AUTO', 'ORIGINAL', 'ROTATED') NOT NULL DEFAULT 'AUTO',
    `duplexFlip` ENUM('LONG_EDGE', 'SHORT_EDGE') NOT NULL DEFAULT 'LONG_EDGE',
    `cropMarks` BOOLEAN NOT NULL DEFAULT true,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PrintSheetLayout_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintSheetGeneration` (
    `id` VARCHAR(191) NOT NULL,
    `output` ENUM('SHEETS', 'ZIP') NOT NULL DEFAULT 'SHEETS',
    `eventId` VARCHAR(191) NOT NULL,
    `layoutId` VARCHAR(191) NULL,
    `layoutSnapshot` JSON NULL,
    `duplex` BOOLEAN NOT NULL DEFAULT false,
    `registrationIds` JSON NOT NULL,
    `status` ENUM('PENDING', 'RUNNING', 'DONE', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lockedBy` VARCHAR(191) NULL,
    `heartbeatAt` DATETIME(3) NULL,
    `sheetCount` INTEGER NULL,
    `badgeCount` INTEGER NULL,
    `skippedIds` JSON NULL,
    `fileKey` VARCHAR(191) NULL,
    `error` TEXT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `printRequestId` VARCHAR(191) NULL,

    INDEX `PrintSheetGeneration_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `PrintSheetGeneration_eventId_idx`(`eventId`),
    UNIQUE INDEX `PrintSheetGeneration_printRequestId_key`(`printRequestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintProduct` (
    `id` VARCHAR(191) NOT NULL,
    `kind` ENUM('BADGE', 'ACCESSORY') NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(191) NOT NULL,
    `category` VARCHAR(60) NULL,
    `description` TEXT NULL,
    `basePrice` INTEGER NOT NULL,
    `minQuantity` INTEGER NOT NULL DEFAULT 1,
    `leadTimeDays` INTEGER NULL,
    `position` INTEGER NOT NULL DEFAULT 0,
    `published` BOOLEAN NOT NULL DEFAULT false,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PrintProduct_slug_key`(`slug`),
    INDEX `PrintProduct_kind_archived_published_idx`(`kind`, `archived`, `published`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintProductImage` (
    `id` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `storageKey` VARCHAR(191) NOT NULL,
    `alt` VARCHAR(200) NOT NULL DEFAULT '',
    `position` INTEGER NOT NULL,

    INDEX `PrintProductImage_productId_position_idx`(`productId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintProductPriceTier` (
    `id` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `minQuantity` INTEGER NOT NULL,
    `unitPrice` INTEGER NOT NULL,

    UNIQUE INDEX `PrintProductPriceTier_productId_minQuantity_key`(`productId`, `minQuantity`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintProductOption` (
    `id` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `help` VARCHAR(300) NULL,
    `type` ENUM('CHOICE', 'MULTI_CHOICE', 'COLOR', 'TEXT', 'FILE', 'QUANTITY_SPLIT') NOT NULL,
    `required` BOOLEAN NOT NULL DEFAULT false,
    `priceDelta` INTEGER NOT NULL DEFAULT 0,
    `maxLength` INTEGER NULL,
    `position` INTEGER NOT NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,

    INDEX `PrintProductOption_productId_position_idx`(`productId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintProductOptionValue` (
    `id` VARCHAR(191) NOT NULL,
    `optionId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(80) NOT NULL,
    `colorHex` VARCHAR(7) NULL,
    `imageKey` VARCHAR(191) NULL,
    `priceDelta` INTEGER NOT NULL DEFAULT 0,
    `position` INTEGER NOT NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,

    INDEX `PrintProductOptionValue_optionId_position_idx`(`optionId`, `position`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintRequest` (
    `id` VARCHAR(191) NOT NULL,
    `reference` VARCHAR(191) NOT NULL,
    `eventId` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NOT NULL,
    `type` ENUM('ADVANCE', 'ONSITE') NOT NULL,
    `status` ENUM('DRAFT', 'SUBMITTED', 'QUOTED', 'ACCEPTED', 'PAID', 'IN_PRODUCTION', 'READY', 'COMPLETED', 'REJECTED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `createdById` VARCHAR(191) NULL,
    `badgeTemplateId` VARCHAR(191) NULL,
    `badgeWidthPx` DOUBLE NULL,
    `badgeHeightPx` DOUBLE NULL,
    `badgePages` INTEGER NULL,
    `templatePinned` BOOLEAN NOT NULL DEFAULT false,
    `delivery` ENUM('PICKUP', 'DELIVERY') NULL,
    `deliveryAddress` TEXT NULL,
    `deliveryContactName` VARCHAR(191) NULL,
    `deliveryContactPhone` VARCHAR(191) NULL,
    `wantedBy` DATETIME(3) NULL,
    `estimatedQuantity` INTEGER NULL,
    `onsiteSchedule` JSON NULL,
    `onsiteLocation` TEXT NULL,
    `onsiteContactName` VARCHAR(191) NULL,
    `onsiteContactPhone` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `quoteVersion` INTEGER NOT NULL DEFAULT 0,
    `acceptedVersion` INTEGER NULL,
    `acceptedTotal` INTEGER NULL,
    `acceptedAt` DATETIME(3) NULL,
    `acceptedById` VARCHAR(191) NULL,
    `total` INTEGER NOT NULL DEFAULT 0,
    `marginPercent` INTEGER NULL,
    `parentRequestId` VARCHAR(191) NULL,
    `submittedAt` DATETIME(3) NULL,
    `quotedAt` DATETIME(3) NULL,
    `paidAt` DATETIME(3) NULL,
    `paidPaymentId` VARCHAR(191) NULL,
    `completedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PrintRequest_reference_key`(`reference`),
    INDEX `PrintRequest_eventId_status_idx`(`eventId`, `status`),
    INDEX `PrintRequest_status_submittedAt_idx`(`status`, `submittedAt`),
    INDEX `PrintRequest_orgId_idx`(`orgId`),
    INDEX `PrintRequest_parentRequestId_idx`(`parentRequestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintRequestItem` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `registrationId` VARCHAR(191) NOT NULL,
    `position` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `PrintRequestItem_registrationId_idx`(`registrationId`),
    UNIQUE INDEX `PrintRequestItem_requestId_registrationId_key`(`requestId`, `registrationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintRequestPrint` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `registrationId` VARCHAR(191) NULL,
    `printedById` VARCHAR(191) NULL,
    `printedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `reprint` BOOLEAN NOT NULL DEFAULT false,

    INDEX `PrintRequestPrint_requestId_reprint_idx`(`requestId`, `reprint`),
    INDEX `PrintRequestPrint_registrationId_idx`(`registrationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `OrgPrintCredit` (
    `id` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NOT NULL,
    `kind` ENUM('EARNED', 'SPENT') NOT NULL,
    `amount` INTEGER NOT NULL,
    `requestId` VARCHAR(191) NULL,
    `quantity` INTEGER NULL,
    `unitPrice` INTEGER NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `OrgPrintCredit_orgId_createdAt_idx`(`orgId`, `createdAt`),
    UNIQUE INDEX `OrgPrintCredit_requestId_kind_key`(`requestId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintQuoteLine` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `kind` ENUM('PRODUCT', 'SERVICE', 'DISCOUNT', 'CUSTOM') NOT NULL,
    `productId` VARCHAR(191) NULL,
    `label` VARCHAR(191) NOT NULL,
    `optionsSnapshot` JSON NULL,
    `choices` JSON NULL,
    `quantity` INTEGER NOT NULL,
    `unitPrice` INTEGER NOT NULL,
    `lineTotal` INTEGER NOT NULL,
    `position` INTEGER NOT NULL,
    `addedBy` ENUM('ORGANIZER', 'STAFF') NOT NULL,
    `priceOverridden` BOOLEAN NOT NULL DEFAULT false,
    `quantityOverridden` BOOLEAN NOT NULL DEFAULT false,
    `usesOrgCredit` BOOLEAN NOT NULL DEFAULT false,
    `removedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PrintQuoteLine_requestId_removedAt_idx`(`requestId`, `removedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintRequestRead` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `lastReadAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `PrintRequestRead_requestId_userId_key`(`requestId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `PrintRequestMessage` (
    `id` VARCHAR(191) NOT NULL,
    `requestId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NULL,
    `side` ENUM('ORGANIZER', 'STAFF', 'SYSTEM') NOT NULL,
    `kind` ENUM('MESSAGE', 'EVENT') NOT NULL,
    `body` TEXT NOT NULL,
    `eventType` VARCHAR(191) NULL,
    `details` JSON NULL,
    `attachmentKey` VARCHAR(191) NULL,
    `internal` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `PrintRequestMessage_requestId_createdAt_idx`(`requestId`, `createdAt`),
    INDEX `PrintRequestMessage_attachmentKey_idx`(`attachmentKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Role` (
    `id` VARCHAR(191) NOT NULL,
    `scope` ENUM('PLATFORM', 'ORG', 'EVENT', 'PARTICIPANT') NOT NULL,
    `systemKey` VARCHAR(191) NULL,
    `name` VARCHAR(191) NOT NULL,
    `description` TEXT NULL,
    `orgId` VARCHAR(191) NULL,
    `archived` BOOLEAN NOT NULL DEFAULT false,
    `archivedAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `Role_systemKey_key`(`systemKey`),
    INDEX `Role_orgId_scope_idx`(`orgId`, `scope`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RolePermission` (
    `roleId` VARCHAR(191) NOT NULL,
    `permission` VARCHAR(191) NOT NULL,

    PRIMARY KEY (`roleId`, `permission`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `UserPermissionOverride` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `orgId` VARCHAR(191) NULL,
    `permission` VARCHAR(191) NOT NULL,
    `effect` ENUM('GRANT', 'REVOKE') NOT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `UserPermissionOverride_orgId_idx`(`orgId`),
    UNIQUE INDEX `UserPermissionOverride_userId_orgId_permission_key`(`userId`, `orgId`, `permission`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `User` ADD CONSTRAINT `User_platformRoleId_fkey` FOREIGN KEY (`platformRoleId`) REFERENCES `Role`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrgMembership` ADD CONSTRAINT `OrgMembership_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrgMembership` ADD CONSTRAINT `OrgMembership_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrgMembership` ADD CONSTRAINT `OrgMembership_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Event` ADD CONSTRAINT `Event_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EventMembership` ADD CONSTRAINT `EventMembership_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EventMembership` ADD CONSTRAINT `EventMembership_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EventMembership` ADD CONSTRAINT `EventMembership_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Category` ADD CONSTRAINT `Category_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `CategoryTemplate` ADD CONSTRAINT `CategoryTemplate_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Registration` ADD CONSTRAINT `Registration_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Registration` ADD CONSTRAINT `Registration_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Registration` ADD CONSTRAINT `Registration_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Registration` ADD CONSTRAINT `Registration_rejectionReasonId_fkey` FOREIGN KEY (`rejectionReasonId`) REFERENCES `RejectionReason`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProfileSubmission` ADD CONSTRAINT `ProfileSubmission_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ProfileSubmission` ADD CONSTRAINT `ProfileSubmission_rejectionReasonId_fkey` FOREIGN KEY (`rejectionReasonId`) REFERENCES `RejectionReason`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlockedEmail` ADD CONSTRAINT `BlockedEmail_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BlockedDocument` ADD CONSTRAINT `BlockedDocument_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EventSettings` ADD CONSTRAINT `EventSettings_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ActivityLog` ADD CONSTRAINT `ActivityLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Subscription` ADD CONSTRAINT `Subscription_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Subscription` ADD CONSTRAINT `Subscription_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `Plan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Subscription` ADD CONSTRAINT `Subscription_scheduledPlanId_fkey` FOREIGN KEY (`scheduledPlanId`) REFERENCES `Plan`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `SubscriptionReminder` ADD CONSTRAINT `SubscriptionReminder_subscriptionId_fkey` FOREIGN KEY (`subscriptionId`) REFERENCES `Subscription`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `Plan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_printRequestId_fkey` FOREIGN KEY (`printRequestId`) REFERENCES `PrintRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Payment` ADD CONSTRAINT `Payment_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Notification` ADD CONSTRAINT `Notification_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintSheetLayout` ADD CONSTRAINT `PrintSheetLayout_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintSheetGeneration` ADD CONSTRAINT `PrintSheetGeneration_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintSheetGeneration` ADD CONSTRAINT `PrintSheetGeneration_layoutId_fkey` FOREIGN KEY (`layoutId`) REFERENCES `PrintSheetLayout`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintSheetGeneration` ADD CONSTRAINT `PrintSheetGeneration_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintSheetGeneration` ADD CONSTRAINT `PrintSheetGeneration_printRequestId_fkey` FOREIGN KEY (`printRequestId`) REFERENCES `PrintRequest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintProduct` ADD CONSTRAINT `PrintProduct_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintProductImage` ADD CONSTRAINT `PrintProductImage_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `PrintProduct`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintProductPriceTier` ADD CONSTRAINT `PrintProductPriceTier_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `PrintProduct`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintProductOption` ADD CONSTRAINT `PrintProductOption_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `PrintProduct`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintProductOptionValue` ADD CONSTRAINT `PrintProductOptionValue_optionId_fkey` FOREIGN KEY (`optionId`) REFERENCES `PrintProductOption`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequest` ADD CONSTRAINT `PrintRequest_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `Event`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequest` ADD CONSTRAINT `PrintRequest_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequest` ADD CONSTRAINT `PrintRequest_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequest` ADD CONSTRAINT `PrintRequest_acceptedById_fkey` FOREIGN KEY (`acceptedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequest` ADD CONSTRAINT `PrintRequest_parentRequestId_fkey` FOREIGN KEY (`parentRequestId`) REFERENCES `PrintRequest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestItem` ADD CONSTRAINT `PrintRequestItem_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `PrintRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestItem` ADD CONSTRAINT `PrintRequestItem_registrationId_fkey` FOREIGN KEY (`registrationId`) REFERENCES `Registration`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestPrint` ADD CONSTRAINT `PrintRequestPrint_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `PrintRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestPrint` ADD CONSTRAINT `PrintRequestPrint_registrationId_fkey` FOREIGN KEY (`registrationId`) REFERENCES `Registration`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestPrint` ADD CONSTRAINT `PrintRequestPrint_printedById_fkey` FOREIGN KEY (`printedById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrgPrintCredit` ADD CONSTRAINT `OrgPrintCredit_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrgPrintCredit` ADD CONSTRAINT `OrgPrintCredit_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `PrintRequest`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `OrgPrintCredit` ADD CONSTRAINT `OrgPrintCredit_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintQuoteLine` ADD CONSTRAINT `PrintQuoteLine_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `PrintRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintQuoteLine` ADD CONSTRAINT `PrintQuoteLine_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `PrintProduct`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestRead` ADD CONSTRAINT `PrintRequestRead_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `PrintRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestRead` ADD CONSTRAINT `PrintRequestRead_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestMessage` ADD CONSTRAINT `PrintRequestMessage_requestId_fkey` FOREIGN KEY (`requestId`) REFERENCES `PrintRequest`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `PrintRequestMessage` ADD CONSTRAINT `PrintRequestMessage_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `User`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Role` ADD CONSTRAINT `Role_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RolePermission` ADD CONSTRAINT `RolePermission_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `Role`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserPermissionOverride` ADD CONSTRAINT `UserPermissionOverride_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `UserPermissionOverride` ADD CONSTRAINT `UserPermissionOverride_orgId_fkey` FOREIGN KEY (`orgId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

