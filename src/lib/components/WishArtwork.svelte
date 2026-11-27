<script lang="ts">
 import {base} from '$app/paths';
 let {wish,title}=$props<{wish:number;title:string}>();
 const names=['brandy','birthday-cake','dark-magic-book','vices-book','insomnia-medicine','balance-medicine','mothers-letter','lovers-letter'];
</script>
<img class="wish-artwork" data-wish-art={wish} src={base+`/art/moonlit/wishes/${wish}-${names[wish-1]}.webp`} alt={title} draggable="false"/>
<style>.wish-artwork{width:100%;height:100%;display:block;object-fit:cover;object-position:center}</style>
