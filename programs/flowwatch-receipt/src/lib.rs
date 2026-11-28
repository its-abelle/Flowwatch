//! Publisher-namespaced evidence fingerprints. No claims about evidence truth.
#![allow(unexpected_cfgs)]
use solana_program::{account_info::{next_account_info, AccountInfo}, entrypoint, entrypoint::ProgramResult,
    program::{invoke, invoke_signed}, program_error::ProgramError, pubkey::Pubkey,
    system_instruction, system_program, sysvar::{clock::Clock, rent::Rent, Sysvar}};
entrypoint!(process_instruction);
const MAGIC: &[u8; 8] = b"FLOWRCPT";
const SIZE: usize = 82;
pub fn process_instruction(program_id: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    if data.len() != 34 || data[0] != 0 || data[1] > 1 { return Err(ProgramError::InvalidInstructionData); }
    let mut iter = accounts.iter();
    let payer = next_account_info(&mut iter)?;
    let receipt = next_account_info(&mut iter)?;
    let system = next_account_info(&mut iter)?;
    if !payer.is_signer { return Err(ProgramError::MissingRequiredSignature); }
    if !payer.is_writable || !receipt.is_writable || system.key != &system_program::id() {
        return Err(ProgramError::InvalidAccountData);
    }
    let kind = &data[1..2]; let digest = &data[2..34];
    let seeds = &[b"receipt-v1".as_slice(), payer.key.as_ref(), kind, digest];
    let (expected, bump) = Pubkey::find_program_address(seeds, program_id);
    if receipt.key != &expected { return Err(ProgramError::InvalidSeeds); }
    if receipt.owner == program_id {
        let stored = receipt.try_borrow_data()?;
        if stored.len() == SIZE && &stored[0..8] == MAGIC && stored[8] == 1 && stored[9] == data[1]
            && &stored[10..42] == payer.key.as_ref() && &stored[42..74] == digest { return Ok(()); }
        return Err(ProgramError::InvalidAccountData);
    }
    if receipt.owner != &system_program::id() || !receipt.data_is_empty() { return Err(ProgramError::IllegalOwner); }
    let bump_seed = [bump];
    let signing = &[b"receipt-v1".as_slice(), payer.key.as_ref(), kind, digest, &bump_seed];
    let needed = Rent::get()?.minimum_balance(SIZE).saturating_sub(receipt.lamports());
    if needed > 0 {
        invoke(&system_instruction::transfer(payer.key, receipt.key, needed), &[payer.clone(), receipt.clone(), system.clone()])?;
    }
    invoke_signed(&system_instruction::allocate(receipt.key, SIZE as u64), &[receipt.clone(), system.clone()], &[signing])?;
    invoke_signed(&system_instruction::assign(receipt.key, program_id), &[receipt.clone(), system.clone()], &[signing])?;
    let mut stored = receipt.try_borrow_mut_data()?;
    stored[0..8].copy_from_slice(MAGIC); stored[8] = 1; stored[9] = data[1];
    stored[10..42].copy_from_slice(payer.key.as_ref()); stored[42..74].copy_from_slice(digest);
    stored[74..82].copy_from_slice(&Clock::get()?.slot.to_le_bytes());
    Ok(())
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_bad_instruction_before_accounts() {
        for bytes in [vec![], vec![0;33], vec![0;35], { let mut b=vec![0;34]; b[1]=2; b }, { let mut b=vec![0;34]; b[0]=1; b }] {
            assert_eq!(process_instruction(&Pubkey::new_unique(), &[], &bytes), Err(ProgramError::InvalidInstructionData));
        }
    }
}
