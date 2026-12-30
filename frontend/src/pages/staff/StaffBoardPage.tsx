import { useAuth } from "@/lib/auth";
import { ComplaintsBoardPage } from "../warden/ComplaintsBoardPage";
import { CafeStaffBoard } from "./CafeStaffBoard";
import { GymStaffBoard } from "./GymStaffBoard";
import { LibraryStaffBoard } from "./LibraryStaffBoard";
import { MedicalCareBoard } from "./MedicalCareBoard";
import { MessStaffBoard } from "./MessStaffBoard";

export function StaffBoardPage() {
  const { user } = useAuth();
  switch (user?.facility) {
    case "GYM":
      return <GymStaffBoard />;
    case "CAFE":
      return <CafeStaffBoard />;
    case "LIBRARY":
      return <LibraryStaffBoard />;
    case "MESS":
      return <MessStaffBoard />;
    case "MAINTENANCE":
      return <ComplaintsBoardPage />;
    case "MEDICAL":
      return <MedicalCareBoard mode="MEDICAL" />;
    case "COUNSELLING":
      return <MedicalCareBoard mode="COUNSELLING" />;
    default:
      return <ComplaintsBoardPage />;
  }
}
