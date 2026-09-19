import type { Loan, PrismaClient } from "@prisma/client";

export function countActiveLoans(prisma: PrismaClient, clothingItemId: string): Promise<number> {
  return prisma.loan.count({ where: { clothingItemId, returnedAt: null } });
}

export function createLoan(
  prisma: PrismaClient,
  input: { clothingItemId: string; userId: string; personId: string; lentAt: Date },
): Promise<Loan> {
  return prisma.loan.create({ data: input });
}

export function returnLoan(prisma: PrismaClient, loanId: string, returnedAt: Date): Promise<Loan> {
  return prisma.loan.update({ where: { id: loanId }, data: { returnedAt } });
}
