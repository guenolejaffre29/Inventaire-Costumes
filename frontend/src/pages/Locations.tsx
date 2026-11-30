import { locationsApi } from "../api/taxonomies";
import { TreeManager } from "../components/TreeManager";
import type { Location } from "../api/types";

export default function Locations() {
  return (
    <TreeManager<Location>
      title="Emplacements"
      emptyLabel="Aucun emplacement pour l'instant."
      queryKey="locations"
      api={locationsApi}
      deleteWarning="Les costumes à cet emplacement n'auront plus d'emplacement, et ses sous-emplacements passeront au premier niveau."
    />
  );
}
