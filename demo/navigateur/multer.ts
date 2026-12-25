import { fichiers, randomUUID } from './systeme.ts'

class MulterError extends Error { code = 'LIMIT_FILE_SIZE' }
export default function multer(o: any) {
  return {
    single: (champ: string) => async (req: any) => {
      const f = req.formulaire?.get?.(champ) as File | null
      if (!f) return
      const decrit = { originalname: f.name, filename: randomUUID(), size: f.size }
      o.fileFilter(req, decrit, (e: unknown) => { if (e) throw e })
      if (f.size > o.limits.fileSize) throw new MulterError()
      fichiers.set(decrit.filename, f)
      req.file = decrit
    },
  }
}
multer.diskStorage = () => null
multer.MulterError = MulterError
